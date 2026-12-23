// 入力上限（Q03 の提案値。iPhone 実測による確定は未実施）。
export const LIMITS = Object.freeze({
  maxTextChars: 600000,
  maxLines: 12000,
  zipMaxBytes: 25 * 1024 * 1024,
  zipMaxEntries: 3000,
  zipMaxTotalBytes: 60 * 1024 * 1024,
  zipMaxFileBytes: 2 * 1024 * 1024,
  zipMaxPathLen: 400,
  indexMaxFiles: 400,
  indexMaxFileChars: 300000,
  analyzeTimeoutMs: 30000,
  zipTimeoutMs: 120000,
  searchMaxResults: 80,
});
