// 수집 데이터 파일을 안전하게 읽고 쓰기 (2026-12-07)
//   쓰기: 임시 파일(<이름>.tmp)에 다 쓴 뒤 이름을 바꿔 끼운다 → 쓰는 도중 PC가 꺼져도 원래 파일이 반쯤 잘린 채 남지 않는다.
//   읽기: JSON 이 깨져 있으면 빈 값으로 넘어가지 않고 오류로 끝낸다 → 깨진 파일을 새 데이터로 덮어써 기록을 날리는 일을 막는다.
import { readFileSync, writeFileSync, existsSync, renameSync, openSync, writeSync, fsyncSync, closeSync, rmSync } from "node:fs";

export function readJsonStrict(file, fallback) {
  if (!existsSync(file)) return fallback;
  const txt = readFileSync(file, "utf8");
  try {
    return JSON.parse(txt);
  } catch (e) {
    throw new Error(`데이터 파일이 깨져 있어 중단합니다(덮어쓰지 않음): ${file} — ${e.message}. ` +
      `git 에서 마지막 정상본을 되살린 뒤 다시 실행하세요 (예: git checkout HEAD -- ${file.replace(/\\/g, "/").split("/").slice(-2).join("/")})`);
  }
}

function sleepMs(ms) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); }

export function writeTextAtomic(file, text) {
  const tmp = file + ".tmp";
  const fd = openSync(tmp, "w");
  try { writeSync(fd, text, null, "utf8"); fsyncSync(fd); } finally { closeSync(fd); }
  // 윈도우에서는 백신·git 등이 잠깐 파일을 잡고 있으면 이름 바꾸기가 실패할 수 있어 몇 번 다시 시도한다.
  let lastErr = null;
  for (let i = 0; i < 10; i++) {
    try { renameSync(tmp, file); return; } catch (e) { lastErr = e; sleepMs(300); }
  }
  // 끝내 못 바꾸면 예전 방식(바로 쓰기)으로라도 저장한다 — 수집이 멈추는 것보다는 낫다.
  console.log(`  ⚠ 임시 파일 이름 바꾸기 실패(${lastErr && lastErr.code}) → 바로 쓰기로 저장: ${file}`);
  writeFileSync(file, text, "utf8");
  try { rmSync(tmp, { force: true }); } catch { /* 남아도 .gitignore 로 무시됨 */ }
}

export function writeJsonAtomic(file, obj, space = 2) {
  writeTextAtomic(file, JSON.stringify(obj, null, space));
}
