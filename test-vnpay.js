// Test VNPay configuration
import dotenv from 'dotenv';
import { VNPay } from 'vnpay';

dotenv.config();

console.log('🔍 Kiểm tra cấu hình VNPay...\n');

// Kiểm tra biến môi trường
const requiredEnvVars = ['VNP_TMN_CODE', 'VNP_SECURE_SECRET', 'VNP_HOST', 'VNP_RETURN_URL', 'VNP_IP_ADDR'];
const missingVars = requiredEnvVars.filter(varName => !process.env[varName]);

if (missingVars.length > 0) {
  console.error('❌ Thiếu biến môi trường:', missingVars.join(', '));
  process.exit(1);
}

console.log('✅ Tất cả biến môi trường đã có');

// Kiểm tra secret không phải placeholder
if (process.env.VNP_SECURE_SECRET === 'SECRET_KEY_HERE' || process.env.VNP_SECURE_SECRET === 'YOUR_VNPAY_SECRET_HERE') {
  console.error('❌ VNP_SECURE_SECRET vẫn là placeholder. Hãy thay bằng secret thật từ VNPay.');
  process.exit(1);
}

console.log('✅ Secret key đã được cấu hình');

// Test khởi tạo VNPay
try {
  const vnpay = new VNPay({
    tmnCode: process.env.VNP_TMN_CODE,
    secureSecret: process.env.VNP_SECURE_SECRET,
    vnpayHost: process.env.VNP_HOST,
    testMode: true,
    hashAlgorithm: 'SHA512',
  });

  console.log('✅ VNPay khởi tạo thành công');

  // Test tạo URL thanh toán mẫu
  const testUrl = vnpay.buildPaymentUrl({
    vnp_Amount: 100000, // 100k VND
    vnp_IpAddr: process.env.VNP_IP_ADDR,
    vnp_ReturnUrl: process.env.VNP_RETURN_URL,
    vnp_TxnRef: 'TEST_123',
    vnp_OrderInfo: 'Test thanh toán',
  });

  console.log('✅ URL thanh toán mẫu được tạo thành công');
  console.log('📋 URL mẫu:', testUrl.substring(0, 100) + '...');

} catch (error) {
  console.error('❌ Lỗi khởi tạo VNPay:', error.message);
  process.exit(1);
}

console.log('\n🎉 Cấu hình VNPay hoàn tất và sẵn sàng sử dụng!');
console.log('📖 Đọc hướng dẫn chi tiết trong file VNPAY_SETUP.md');