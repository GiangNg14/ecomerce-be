// routes/orders.js
import express from "express";
import Order from "../models/Order.js";
import jwt from "jsonwebtoken";
import { sendDeliveryConfirmationEmail, sendCancellationEmail } from "../helpers/send.mail.js";

const router = express.Router();

// auth an toàn hơn
const auth = (req, res, next) => {
  const authz = req.headers.authorization || "";
  const token = authz.startsWith("Bearer ") ? authz.slice(7) : null;
  if (!token) return res.status(401).json({ success: false, message: "No token provided" });
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch (e) {
    return res.status(401).json({ success: false, message: "Invalid token" });
  }
};

const requireAdmin = (req, res, next) => {
  if (req.user?.role === "admin") return next();
  return res.status(403).json({ success: false, message: "Forbidden" });
};

// ràng buộc chuyển trạng thái
const ALLOWED = {
  pending: ["processing","cancelled"],
  processing: ["shipped","cancelled"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: [],
};
const assertValidTransition = (current, next) => {
  if (!Object.prototype.hasOwnProperty.call(ALLOWED, next)) {
    throw new Error("Trạng thái không hợp lệ");
  }
  if (!ALLOWED[current].includes(next)) {
    throw new Error(`Không được chuyển từ ${current} -> ${next}`);
  }
};

/* ====== USER SCOPE ====== */

// GET /api/orders?page=&limit=  (đơn của chính user, có phân trang)
router.get("/", auth, async (req, res) => {
  try {
    const pageNum = Math.max(parseInt(req.query.page || 1), 1);
    const limitNum = Math.max(parseInt(req.query.limit || 10), 1);
    const query = { userId: req.user.id };

    const [orders, totalOrders] = await Promise.all([
      Order.find(query).sort({ createdAt: -1 }).skip((pageNum - 1) * limitNum).limit(limitNum).lean(),
      Order.countDocuments(query),
    ]);

    return res.status(200).json({
      success: true,
      orders,
      totalOrders,
      totalPages: Math.ceil(totalOrders / limitNum),
      currentPage: pageNum,
    });
  } catch (e) {
    return res.status(500).json({ success: false, message: "Failed to fetch orders", error: e.message });
  }
});

// POST /api/orders  (tạo order)
router.post("/", async (req, res) => {
  try {
    const newOrder = new Order(req.body);
    await newOrder.save();
    return res.status(201).json({ success: true, message: "Order created successfully", order: newOrder });
  } catch (e) {
    return res.status(500).json({ success: false, message: "Failed to create order", error: e.message });
  }
});

// GET /api/orders/:orderId (user xem order của mình)
router.get("/:orderId", auth, async (req, res) => {
  try {
    const order = await Order.findById(req.params.orderId);
    if (!order) return res.status(404).json({ success: false, message: "Order not found" });
    // nếu cần hạn chế: if (order.userId.toString() !== req.user.id && req.user.role!=="admin") return res.status(403)...
    return res.status(200).json({ success: true, order });
  } catch (e) {
    return res.status(500).json({ success: false, message: "Server error" });
  }
});

// DELETE /api/orders/:orderId (xóa một đơn)
router.delete("/:orderId", auth, async (req, res) => {
  try {
    const deletedOrder = await Order.findByIdAndDelete(req.params.orderId);
    if (!deletedOrder) return res.status(404).json({ success: false, message: "Order not found" });
    return res.status(200).json({ success: true, message: "Order deleted successfully", order: deletedOrder });
  } catch (e) {
    return res.status(500).json({ success: false, message: "Failed to delete order", error: e.message });
  }
});

// DELETE /api/orders (xóa tất cả — cân nhắc chỉ admin)
router.delete("/", auth, requireAdmin, async (req, res) => {
  try {
    const result = await Order.deleteMany({});
    return res.status(200).json({ success: true, message: "All orders deleted successfully", deletedCount: result.deletedCount });
  } catch (e) {
    return res.status(500).json({ success: false, message: "Failed to delete orders", error: e.message });
  }
});

/* ====== ADMIN SCOPE khớp frontend ====== */

// GET /api/admin/orders  (frontend fetchOrders)
router.get("/admin/orders", auth, requireAdmin, async (_req, res) => {
  try {
    const orders = await Order.find({}).sort({ createdAt: -1 }).lean();
    return res.status(200).json({ success: true, orders });
  } catch (e) {
    return res.status(500).json({ success: false, message: "Failed to fetch orders", error: e.message });
  }
});

// PATCH /api/admin/orders/:orderId/status  (frontend updateOrderStatus)
router.patch("/admin/:orderId/status", auth, async (req, res) => {
  try {
    const { status } = req.body;
    if (!status || !['pending', 'completed', 'cancelled'].includes(status)) {
      return res.status(400).json({ success: false, message: "Trạng thái không hợp lệ" });
    }

    const order = await Order.findById(req.params.orderId).populate("userId");  // Sử dụng populate để lấy thông tin khách hàng từ userId
    if (!order) return res.status(404).json({ success: false, message: "Order not found" });

    // Cập nhật trạng thái của đơn hàng
    order.orderStatus = status;
    await order.save();

    // Lấy thông tin khách hàng từ populate
    const customerEmail = order.userId.email;  
    const customerName = order.shippingAddress.fullName;   

    // Gửi email khi trạng thái là 'completed'
    if (status === "completed") {
      const orderDetails = `Tên sản phẩm: ${order.items.map(item => item.name).join(", ")}`;  // Ví dụ chi tiết đơn hàng
      try {
        await sendDeliveryConfirmationEmail(customerEmail, customerName, orderDetails);
      } catch (err) {
        console.error(`Lỗi khi gửi email xác nhận giao hàng cho đơn hàng ${order._id}: ${err.message}`);
        return res.status(500).json({ success: false, message: 'Không thể gửi email xác nhận giao hàng' });
      }
    }

    // Gửi email khi trạng thái là 'cancelled'
    if (status === "cancelled") {
      const orderDetails = `Tên sản phẩm: ${order.items.map(item => item.name).join(", ")}`;  // Ví dụ chi tiết đơn hàng
      try {
        await sendCancellationEmail(customerEmail, customerName, orderDetails);
      } catch (err) {
        console.error(`Lỗi khi gửi email hủy đơn hàng cho đơn hàng ${order._id}: ${err.message}`);
        return res.status(500).json({ success: false, message: 'Không thể gửi email hủy đơn hàng' });
      }
    }

    // Trả về thông báo thành công sau khi cập nhật trạng thái
    return res.status(200).json({ success: true, message: "Cập nhật trạng thái thành công", order });
  } catch (e) {
    console.error(`Lỗi khi cập nhật trạng thái đơn hàng ${req.params.orderId}: ${e.message}`);
    return res.status(400).json({ success: false, message: e.message });
  }
});



// GET /api/admin/orders/revenue  (frontend fetchRevenue)
router.get("/admin/orders/revenue", auth, requireAdmin, async (_req, res) => {
  try {
    const agg = await Order.aggregate([
      {
        $group: {
          _id: "$orderStatus",
          totalAmount: { $sum: "$totalAmount" },
          count: { $sum: 1 },
        },
      },
    ]);

    const revenueByStatus = agg.reduce((acc, r) => {
      acc[r._id] = { totalAmount: r.totalAmount, count: r.count };
      return acc;
    }, {});

    const totalAgg = await Order.aggregate([
      { $group: { _id: null, totalAmount: { $sum: "$totalAmount" }, totalOrders: { $sum: 1 } } },
    ]);
    const totals = totalAgg[0] || { totalAmount: 0, totalOrders: 0 };

    return res.status(200).json({
      success: true,
      totalRevenue: totals.totalAmount || 0,
      totalOrders: totals.totalOrders || 0,
      revenueByStatus,
    });
  } catch (e) {
    return res.status(500).json({ success: false, message: "Failed to fetch revenue", error: e.message });
  }
});

export default router;
