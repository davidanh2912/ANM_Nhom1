import { generate } from "./crypto.js";
export const folders = ["Cá nhân", "Công việc", "Tài chính", "Giải trí"];
export const strengths = ["Yếu", "Trung bình", "Mạnh"];
export function strength(password) {
  const categories = [/[a-z]/, /[A-Z]/, /\d/, /[^a-z0-9]/i].filter((r) =>
    r.test(password),
  ).length;
  if (password.length < 10 || new Set(password).size < 6) return 0;
  return password.length >= 16 && categories >= 3 ? 2 : 1;
}
export function demoData() {
  return [
    ["Google", "google.com", 0, 2, 1, 5],
    ["GitHub", "github.com", 1, 2, 1, 68],
    ["Facebook", "facebook.com", 0, 1, 0, 180],
    ["Figma", "figma.com", 1, 2, 1, 360],
    ["Netflix", "netflix.com", 3, 0, 0, 1440],
    ["Spotify", "spotify.com", 3, 2, 0, 2880],
    ["Microsoft", "microsoft.com", 1, 2, 0, 4320],
    ["LinkedIn", "linkedin.com", 1, 1, 0, 5760],
    ["Amazon", "amazon.com", 2, 2, 1, 7200],
    ["Discord", "discord.com", 3, 0, 0, 8640],
    ["Apple", "apple.com", 0, 2, 0, 10080],
    ["PayPal", "paypal.com", 2, 2, 0, 11520],
  ].map(([name, domain, index, level, fav, minutes]) => ({
    id: crypto.randomUUID(),
    revision: 1,
    name,
    url: "https://" + domain,
    notes: "",
    username:
      name === "GitHub"
        ? "minhanh-dev"
        : index === 1
          ? "anh@company.example"
          : "minhanh@example.com",
    password: generate([8, 12, 20][level]),
    folder: folders[index],
    favorite: !!fav,
    deleted: false,
    updated: Date.now() - minutes * 60000,
  }));
}
export function relative(date) {
  const mins = Math.floor((Date.now() - date) / 60000);
  if (mins < 1) return "Vừa xong";
  if (mins < 60) return mins + " phút trước";
  if (mins < 1440) return Math.floor(mins / 60) + " giờ trước";
  if (mins < 2880) return "Hôm qua";
  if (mins < 43200) return Math.floor(mins / 1440) + " ngày trước";
  return new Date(date).toLocaleDateString("vi-VN");
}
export const events = {
  vault_read: "Tải kho mã hóa",
  login: "Đăng nhập thành công",
  login_failed: "Đăng nhập thất bại",
  register: "Đăng ký tài khoản",
  rotate: "Xoay khóa kho",
  reset: "Đặt lại mật khẩu đăng nhập",
  password: "Đổi mật khẩu đăng nhập",
  recovery: "Sử dụng mã khôi phục",
  enroll: "Liên kết ứng dụng xác thực",
  codes: "Tạo bộ mã dự phòng",
  otp_failed: "Xác minh hai lớp thất bại",
  refresh_replay: "Thu hồi phiên do token bị dùng lại",
  vault_post: "Thêm mục vào kho",
  vault_put: "Cập nhật mục trong kho",
  vault_delete: "Xóa vĩnh viễn một mục",
  revoke: "Thu hồi các phiên khác",
  logout: "Đăng xuất",
};
