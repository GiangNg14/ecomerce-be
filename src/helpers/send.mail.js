import nodemailer from 'nodemailer';

// helpers/send.mail.js

export const sendDeliveryConfirmationEmail = async (email, name, orderDetails) => {
  try {
    // Giả sử bạn sử dụng một thư viện gửi email như nodemailer
    const transport = nodemailer.createTransport({
      service: 'gmail',  // Hoặc dịch vụ bạn đang sử dụng
      auth: {
        user: process.env.USER_MAIL,
        pass: process.env.MAIL_PASS,
      },
    });

    const mailOptions = {
      from: process.env.USER_MAIL,
      to: email,
      subject: `Xác nhận giao hàng cho bạn, ${name}`,
      text: `Chào ${name},\n\nĐơn hàng của bạn đã được giao thành công.\nChi tiết đơn hàng: ${orderDetails}\n\nCảm ơn bạn đã mua sắm tại cửa hàng chúng tôi!`,
    };

    await transport.sendMail(mailOptions);
    console.log(`Email gửi thành công cho ${email}`);
  } catch (err) {
    console.error(`Lỗi khi gửi email xác nhận giao hàng: ${err.message}`);
    throw new Error(`Lỗi khi gửi email xác nhận giao hàng: ${err.message}`);
  }
};

export const sendCancellationEmail = async (email, name, orderDetails) => {
  try {
    // Giả sử bạn sử dụng một thư viện gửi email như nodemailer
    const transport = nodemailer.createTransport({
      service: 'gmail',  // Hoặc dịch vụ bạn đang sử dụng
      auth: {
        user: process.env.USER_MAIL,
        pass: process.env.MAIL_PASS,
      },
    });

    const mailOptions = {
      from: process.env.USER_MAIL,
      to: email,
      subject: `Đơn hàng đã bị hủy, ${name}`,
      text: `Chào ${name},\n\nRất tiếc, đơn hàng của bạn đã bị hủy.\nChi tiết đơn hàng: ${orderDetails}\n\nChúng tôi rất tiếc về sự bất tiện này!`,
    };

    await transport.sendMail(mailOptions);
    console.log(`Email hủy đơn hàng đã được gửi thành công cho ${email}`);
  } catch (err) {
    console.error(`Lỗi khi gửi email hủy đơn hàng: ${err.message}`);
    throw new Error(`Lỗi khi gửi email hủy đơn hàng: ${err.message}`);
  }
};

