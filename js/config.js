// 遊び心地の数値はここだけ。長さは「竹の外側の半径 = 1」、時間は秒。
export const BAMBOO = {
  wall: 0.17,          // 竹の筒の厚み（竹の太さに対して）
  nodeThick: 0.13,     // 節の板の厚み。厚いほど口のふちが太い
  nodeCup: 0.42,       // 節の板の中央のへこみ。深いほど口の曲がりが強い
  nodeTilt: [0.04, 0.22], // 節の傾き。大きいほど左右で違う口になる
  thickness: 1,        // 竹の太さ。1.2 なら、立っている竹が画面で1.2倍太く見える
  firstNode: [-3.3, -1.5], // いちばん下の節の高さ
  bottom: -4.6,        // 地面
  top: 10,
};

// 竹の種類。gap は節の間隔、lean は傾き（ラジアン）、size は太さ、sway は揺れの大きさ
export const KINDS = {
  straight: { gap: [3.6, 5.0] },
  knotty: { gap: [2.1, 2.8] },
  lean: { gap: [2.9, 4.6], lean: [0.16, 0.27] },
  thick: { gap: [3.2, 4.6], size: 1.28 },
  windy: { gap: [2.8, 4.4], sway: 0.12 },
};

export const TIME = {
  hush: 0.12,   // 触れてから周りの音が消えるまで
  beat: 0.42,   // 「スッ」から、上の竹がすべり出すまで
  fall: 0.5,    // すべり出してから「コーン」まで
  turn: 1.05,   // くるりと正面を向くまで
  sink: 0.16,   // 斬った竹が下がる
  rise: 0.42,   // 次の竹が立つ
  stow: 0.55,   // 斬った竹が横へ退く
  deliver: 0.9, // 客の玄関へ場面が変わる
  gather: 1.9,  // 3本が集まって門松になる
};

export const CUT = {
  minAcross: 0.5,  // なぞった線が、竹の幅のこれ以上を横切れば斬れる
  maxSlope: 4.2,   // これより縦に近い線は空振り（約77度）
};

// 切り口の分け方。共有の文とテストに使う。見た目には使わない
export const FACE = { flat: 20, center: 0.5 };

// 福（0〜100）。注文どおりかが7割、高さのつり合いが3割
export const LUCK = { order: 70, height: 30, step: [0.6, 2.4], none: 5 }; // step は隣どうしの段差のちょうどよい幅

export const VIEW = { fov: 30, height: 10.4, width: 4.7, eye: 0.9, look: 0.5, faceLift: 24, facePad: 1.5 };

// 広告を見て斬り直す（アプリだけ）。limit は門松1つで使える回数、wait は顔を見せてから案内を出すまで、show は案内を出しておく長さ
export const REDO = { limit: 1, wait: 2.2, show: 7 };
