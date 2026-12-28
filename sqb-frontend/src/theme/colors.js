// Tất cả mã màu của ứng dụng đặt tại đây (yêu cầu phi chức năng: không dùng tên màu, lưu tập trung 1 file)
// 2 theme: light (mặc định) + dark. lib/theme.ts đọc file này để gán CSS vars --sqb-* lúc runtime.
export const themes = {
  light: {
    primary: '#0866FF',
    primaryHover: '#075CE5',
    bg: '#F2F4F7',
    surface: '#FFFFFF',
    text: '#080809',
    textMuted: '#65676B',
    border: '#CED0D4',
    danger: '#C8102E',
    success: '#1E8639',
    warning: '#F7B928',
    // Vàng đậm cho chữ và icon nhỏ: vàng thường quá nhạt trên nền trắng
    warningText: '#946200',
    like: '#0866FF',
    // Nút phụ / hover / bong bóng tin (FB 2023+)
    secondaryBtn: '#E4E6EB',
    secondaryBtnHover: '#D8DADF',
    hoverBg: '#F0F2F5',
    sent: '#0866FF',
    // Nền đặc của nút, huy hiệu có chữ trắng: giữ đậm ở cả hai chế độ để chữ dễ đọc
    sentHover: '#075CE5',
    warningSolid: '#946200',
    successSolid: '#1E8639',
    dangerSolid: '#D21E3C',
    // Nút xanh "Tạo tài khoản mới" trang đăng nhập (FB)
    signup: '#42B72A',
    signupHover: '#36A420',
  },
  dark: {
    primary: '#4D9BFF',
    primaryHover: '#6BADFF',
    bg: '#1C1C1D',
    surface: '#252728',
    text: '#E2E5E9',
    textMuted: '#B0B3B8',
    border: '#3E4042',
    danger: '#FF7D8E',
    warning: '#F7B928',
    warningText: '#D99A0B',
    success: '#45BD62',
    like: '#5890FF',
    secondaryBtn: '#3A3B3C',
    secondaryBtnHover: '#4E4F50',
    hoverBg: '#3A3B3C',
    sent: '#0866FF',
    // Nền đặc của nút, huy hiệu có chữ trắng: giữ đậm ở cả hai chế độ để chữ dễ đọc
    sentHover: '#075CE5',
    warningSolid: '#946200',
    successSolid: '#1E8639',
    dangerSolid: '#D21E3C',
    signup: '#42B72A',
    signupHover: '#36A420',
  },
}

// Giữ export cũ để tương thích
export const colors = themes.light
