// Tất cả mã màu của ứng dụng đặt tại đây (yêu cầu phi chức năng: không dùng tên màu, lưu tập trung 1 file)
// 2 theme: light (mặc định) + dark. lib/theme.ts đọc file này để gán CSS vars --sqb-* lúc runtime.
export const themes = {
  light: {
    primary: '#1877F2',
    primaryHover: '#166FE5',
    bg: '#F0F2F5',
    surface: '#FFFFFF',
    text: '#050505',
    textMuted: '#65676B',
    border: '#CED0D4',
    danger: '#E41E3F',
    success: '#31A24C',
    warning: '#F7B928',
    like: '#1877F2',
    // Nút phụ / hover / bong bóng tin (FB 2023+)
    secondaryBtn: '#E4E6EB',
    secondaryBtnHover: '#D8DADF',
    hoverBg: '#F0F2F5',
    sent: '#0084FF',
    // Nút xanh "Tạo tài khoản mới" trang đăng nhập (FB)
    signup: '#42B72A',
    signupHover: '#36A420',
  },
  dark: {
    primary: '#2374E1',
    primaryHover: '#3982EC',
    bg: '#18191A',
    surface: '#242526',
    text: '#E4E6EB',
    textMuted: '#B0B3B8',
    border: '#3E4042',
    danger: '#F35369',
    warning: '#F7B928',
    success: '#45BD62',
    like: '#5890FF',
    secondaryBtn: '#3A3B3C',
    secondaryBtnHover: '#4E4F50',
    hoverBg: '#3A3B3C',
    sent: '#0084FF',
    signup: '#42B72A',
    signupHover: '#36A420',
  },
}

// Giữ export cũ để tương thích
export const colors = themes.light
