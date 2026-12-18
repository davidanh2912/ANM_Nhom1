const encoder = new TextEncoder();
const random = (n) => crypto.getRandomValues(new Uint8Array(n));
export const encode = (v) =>
  btoa(String.fromCharCode(...v))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
const decode = (v) =>
  Uint8Array.from(atob(v.replaceAll("-", "+").replaceAll("_", "/")), (c) =>
    c.charCodeAt(0),
  );
async function masterKey(password, salt) {
  const input = encoder.encode(password);
  try {
    const seed = await crypto.subtle.importKey("raw", input, "PBKDF2", false, [
      "deriveKey",
    ]);
    return await crypto.subtle.deriveKey(
      {
        name: "PBKDF2",
        salt: decode(salt),
        iterations: 600000,
        hash: "SHA-256",
      },
      seed,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );
  } finally {
    input.fill(0);
  }
}
async function seal(key, bytes, context) {
  const iv = random(12);
  const result = new Uint8Array(
    await crypto.subtle.encrypt(
      {
        name: "AES-GCM",
        iv,
        additionalData: encoder.encode(context),
        tagLength: 128,
      },
      key,
      bytes,
    ),
  );
  return {
    iv: encode(iv),
    ciphertext: encode(result.slice(0, -16)),
    tag: encode(result.slice(-16)),
  };
}
async function open(key, box, context) {
  const data = new Uint8Array([...decode(box.ciphertext), ...decode(box.tag)]);
  return new Uint8Array(
    await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: decode(box.iv),
        additionalData: encoder.encode(context),
        tagLength: 128,
      },
      key,
      data,
    ),
  );
}
const importVault = (raw) =>
  crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
const wrapContext = (email, generation) =>
  JSON.stringify(["KeyVault-v1", email, generation]);
const context = (user, id, revision) =>
  JSON.stringify(["Item-v1", user.email, user.generation, id, revision]);
export async function createVault(email, password, generation = 1) {
  const salt = encode(random(16)),
    raw = random(32);
  try {
    const master = await masterKey(password, salt);
    const wrapped = await seal(master, raw, wrapContext(email, generation));
    return { key: await importVault(raw), salt, wrapped };
  } finally {
    raw.fill(0);
  }
}
export async function unlock(user, password) {
  const raw = await open(
    await masterKey(password, user.salt),
    user.wrapped,
    wrapContext(user.email, user.generation),
  );
  try {
    return await importVault(raw);
  } finally {
    raw.fill(0);
  }
}
export async function encryptItem(user, key, record) {
  const { id, revision, ...content } = record;
  const bytes = encoder.encode(JSON.stringify(content));
  try {
    if (bytes.length > 12288) throw new Error("ITEM_SIZE");
    return {
      id,
      revision,
      generation: user.generation,
      box: await seal(key, bytes, context(user, id, revision)),
    };
  } finally {
    bytes.fill(0);
  }
}
export async function decryptItem(user, key, { id, revision, box }) {
  const raw = await open(key, box, context(user, id, revision));
  try {
    return { ...JSON.parse(new TextDecoder().decode(raw)), id, revision };
  } finally {
    raw.fill(0);
  }
}
function pick(pool) {
  let n;
  do {
    n = random(1)[0];
  } while (n >= 256 - (256 % pool.length));
  return pool[n % pool.length];
}
export function generate(length = 20, numbers = true, special = true) {
  const groups = ["abcdefghijkmnopqrstuvwxyz", "ABCDEFGHJKLMNPQRSTUVWXYZ"];
  if (numbers) groups.push("23456789");
  if (special) groups.push("!@#$%&*+-=?_");
  let value;
  do {
    value = Array.from({ length }, () => pick(groups.join(""))).join("");
  } while (!groups.every((pool) => [...value].some((c) => pool.includes(c))));
  return value;
}
