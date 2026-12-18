import React from "react";
import { ArrowRight, ChevronRight } from "lucide-react";
import { Dialog } from "./ui.jsx";
import { strength } from "./model.js";

export function Health({ records, open, report, filter, close }) {
  const counts = [0, 0, 0];
  records.forEach((r) => counts[strength(r.password)]++);
  const score = records.length
    ? Math.round(
        (counts[0] * 30 + counts[1] * 70 + counts[2] * 100) / records.length,
      )
    : 0;
  const labels = ["Yếu", "Trung bình", "Mạnh"];
  return (
    <>
      <section className="health">
        <div className="ring">
          <svg viewBox="0 0 110 110">
            <circle cx="55" cy="55" r="49" />
            <circle
              cx="55"
              cy="55"
              r="49"
              pathLength="100"
              strokeDasharray={score + " 100"}
            />
          </svg>
          <div>
            <b>{records.length ? score : "–"}</b>
            <span>/100</span>
          </div>
        </div>
        <div className="summary">
          <h2>Sức khỏe mật khẩu</h2>
          <div className="metrics">
            {[2, 1, 0].map((i) => (
              <button key={i} onClick={() => filter(i)} className={"s" + i}>
                <i />
                {counts[i]} {labels[i].toLowerCase()}
              </button>
            ))}
          </div>
          <button className="link" onClick={open}>
            Xem báo cáo <ArrowRight />
          </button>
        </div>
        <div className="waves" aria-hidden="true" />
        <img className="art" src="/shield.webp" alt="" />
      </section>
      {report && (
        <Dialog title="Báo cáo sức khỏe mật khẩu" close={close}>
          <div className="stack">
            <p>
              Điểm ước tính từ độ dài và sự đa dạng ký tự, tính ngay trên thiết
              bị. Điểm không phản ánh mật khẩu có từng bị rò rỉ hay không.
            </p>
            {[0, 1, 2].map((i) => (
              <button
                key={i}
                className={"metric-row s" + i}
                onClick={() => filter(i)}
              >
                <i />
                {labels[i]} · {counts[i]} mật khẩu
                <ChevronRight />
              </button>
            ))}
            <p>
              Ưu tiên thay mật khẩu yếu bằng mật khẩu riêng cho từng dịch vụ.
              Dùng trình tạo mật khẩu để tạo chuỗi ngẫu nhiên dài từ 16 ký tự.
            </p>
          </div>
        </Dialog>
      )}
    </>
  );
}
