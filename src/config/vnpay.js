import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

export const vnpayConfig = {
    tmnCode: 'AKHWRJTK',
    hashSecret: 'IGPCKQUTCTEZIPJNRGPCYDWSOFEYZVJE',
    url: process.env.VNP_URL || '',
    returnUrl: process.env.VNP_RETURN_URL || ''
}; 