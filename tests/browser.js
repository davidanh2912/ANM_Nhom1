import { chromium } from "playwright";
import { createHash, X509Certificate } from "node:crypto";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { fixture, from32, sample } from "./fixture.js";
import { totp } from "../server/security.js";

const app = await fixture(18445, "dist");
const spki = new X509Certificate(app.cert).publicKey.export({
  type: "spki",
  format: "der",
});
const pin = createHash("sha256").update(spki).digest("base64");
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--ignore-certificate-errors-spki-list=" + pin],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 960 },
  });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.name));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text().slice(0, 100));
  });
  await page.goto(app.origin);
  await page.locator("article").first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  mkdirSync("tmp", { recursive: true });
  for (const width of [1440, 1120, 768, 390, 320]) {
    await page.setViewportSize({ width, height: width < 800 ? 850 : 960 });
    await page.screenshot({ path: "tmp/page-" + width + ".png" });
    assert.equal(
      await page.evaluate(() => document.body.scrollWidth > innerWidth),
      false,
    );
  }
  assert.deepEqual(errors, []);
  console.log("Responsive dashboard OK");
  await page.setViewportSize({ width: 1280, height: 880 });
  const btn = (name) => page.getByRole("button", { name, exact: true });
  const field = (name) => page.locator('input[name="' + name + '"]');
  const submit = () => page.locator("form .primary").click();
  // Mock only the OS clipboard, so the smoke test cannot affect the user's clipboard.
  await page.clock.install();
  await page.evaluate(() => {
    let buffer = "";
    Object.defineProperty(navigator, "clipboard", {
      value: {
        readText: async () => buffer,
        writeText: async (s) => {
          buffer = s;
        },
      },
    });
  });
  const copied = () =>
    page.evaluate(async () => (await navigator.clipboard.readText()).length);
  await btn("Sao chép mật khẩu Google").click();
  assert.ok((await copied()) > 0);
  await page.clock.fastForward(31000);
  assert.equal(await copied(), 0);
  await btn("Sao chép mật khẩu Google").click();
  await page.evaluate(() => navigator.clipboard.writeText("other"));
  await page.clock.fastForward(31000);
  assert.equal(await copied(), 5);
  await page.locator("input[type=search]").fill("GitHub");
  assert.equal(await page.locator("article").count(), 1);
  await page.locator("input[type=search]").fill("");
  await page.clock.fastForward(301000);
  await btn("Mở kho mẫu").click();
  await page.locator("article").first().waitFor();
  console.log(
    "Search, timed clipboard clearing, preserved newer copy and idle lock OK",
  );
  await btn("Bộ lọc").click();
  await btn("Yếu").click();
  assert.equal(await page.locator("article").count(), 2);
  await page.locator(".clear").click();
  await btn("Dạng lưới").click();
  await page.locator(".grid").waitFor();
  await btn("Dạng danh sách").click();
  await btn("Tài khoản").click();
  await btn("Tạo tài khoản").click();
  const master = sample(),
    pw = sample(),
    credential = sample(),
    marker = sample();
  const leaked = [];
  page.on("request", (request) => {
    const payload = request.url() + (request.postData() || "");
    if ([master, marker, credential].some((s) => payload.includes(s)))
      leaked.push("sensitive input sent");
  });
  await page
    .getByLabel("Email")
    .fill(
      sample().toLowerCase().replaceAll("_", "a").replaceAll("-", "a") +
        "@example.com",
    );
  await field("password").fill(pw);
  await field("master").fill(master);
  await field("confirm").fill(master);
  await submit();
  const seed = from32(await page.locator(".seed").innerText());
  await field("otp").fill(totp(seed, Math.floor(Date.now() / 30000)));
  await submit();
  await btn("Tôi đã lưu mã dự phòng").click();
  await field("master").fill(master);
  await submit();
  await page.locator(".empty").waitFor();
  await btn("Thêm mật khẩu").click();
  await field("name").fill(marker);
  await field("url").fill("https://example.com");
  await field("username").fill("qa@example.com");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Tạo mật khẩu", { exact: true }).click();
  await btn("Dùng mật khẩu này").click();
  await page.locator(".has-wand").fill(credential);
  await submit();
  await page.locator("article").waitFor();
  await btn("Khóa kho").click();
  await field("master").fill(master);
  await submit();
  await btn("Hiện mật khẩu " + marker).click();
  assert.ok((await page.locator(".visible").textContent()) === credential);
  await page.locator("article .account").click();
  await btn("Chỉnh sửa").click();
  await field("name").fill("<b>QA record</b>");
  await submit();
  await btn("Thao tác <b>QA record</b>").click();
  assert.equal(await page.locator("article .identity b b").count(), 0);
  await btn("Chuyển vào thùng rác").click();
  await dialog.getByRole("button", { name: "Chuyển vào thùng rác" }).click();
  await page.locator(".empty").waitFor();
  await btn("Thùng rác").click();
  await btn("Khôi phục").click();
  await page.locator(".empty").waitFor();
  await btn("Đăng xuất").click();
  await page.locator(".auth input[type=email]").waitFor();
  await page.reload();
  await page.locator(".auth input[type=email]").waitFor();
  assert.deepEqual(leaked, []);
  assert.deepEqual(
    errors.filter((t) => !t.includes("401")),
    [],
  );
  console.log(
    "Browser E2E OK • register / enroll / encrypt / lock / edit / trash / restore / logout",
  );
} finally {
  await browser.close();
  await app.close();
}
