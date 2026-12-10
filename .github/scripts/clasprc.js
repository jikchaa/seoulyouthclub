// CLASPRC_JSON 비밀값 → ~/.clasprc.json
// 터미널에서 복사하면 긴 값 중간에 줄바꿈·공백이 끼거나 일부가 깨진다.
// 통째로 읽히면 그대로 쓰고, 안 되면 배포에 꼭 필요한 세 값(client_id·client_secret·refresh_token)만 골라 쓴다.
// 값 자체는 로그에 절대 찍지 않는다.
const fs = require("fs"), os = require("os");
const raw = String(process.env.CLASPRC || "").replace(/[\r\n]+/g, "").trim();
let out = null;
try {
  const j = JSON.parse(raw);
  if (j && (j.tokens || j.token || j.refresh_token)) out = j;
} catch (e) {}
if (!out) {
  const pick = k => {
    const m = raw.match(new RegExp('"' + k + '"\\s*:\\s*"([^"]+)"'));
    return m ? m[1].replace(/\s+/g, "") : "";
  };
  const t = { client_id: pick("client_id"), client_secret: pick("client_secret"), refresh_token: pick("refresh_token"), type: "authorized_user" };
  const miss = ["client_id", "client_secret", "refresh_token"].filter(k => !t[k]);
  if (miss.length) {
    console.log("::error::CLASPRC_JSON에서 " + miss.join(", ") + " 값을 읽지 못했습니다. Cloud Shell에서 `cloudshell download ~/.clasprc.json`으로 파일을 받아 메모장으로 열고 전체를 복사해 다시 넣어 주세요.");
    process.exit(1);
  }
  console.log("CLASPRC_JSON 전체는 깨져 있어 필요한 세 값만 골라 사용합니다.");
  out = { tokens: { default: t } };
}
fs.writeFileSync(os.homedir() + "/.clasprc.json", JSON.stringify(out), { mode: 0o600 });
