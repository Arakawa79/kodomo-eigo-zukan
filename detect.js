// 同梱した TensorFlow.js と COCO-SSD（web/ml/）で、ブラウザの中だけで物を認識する。
// パスは <base href> を基準にするので、サブパスで公開しても動く。
(() => {
  let modelPromise = null;

  const assetUrl = (path) => new URL(path, document.baseURI).href;

  const loadScript = (path) =>
    new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = assetUrl(path);
      script.onload = resolve;
      script.onerror = () => {
        script.remove();
        reject(new Error(`読み込みに失敗しました: ${path}`));
      };
      document.head.appendChild(script);
    });

  const createModel = async () => {
    if (!window.tf) await loadScript('ml/tf.min.js');
    if (!window.cocoSsd) await loadScript('ml/coco-ssd.min.js');
    return window.cocoSsd.load({
      base: 'lite_mobilenet_v2',
      modelUrl: assetUrl('ml/model.json'),
    });
  };

  // 回線が止まると読み込みが終わらないことがあるので、時間を区切る
  const LOAD_TIMEOUT_MS = 90000;

  const withTimeout = (promise, ms) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('モデルの読み込みが時間切れです')), ms);
      promise.then(resolve, reject).finally(() => clearTimeout(timer));
    });

  const load = () => {
    if (!modelPromise) {
      modelPromise = withTimeout(createModel(), LOAD_TIMEOUT_MS).catch((error) => {
        modelPromise = null; // 次の呼び出しで読み込み直せるようにする
        throw error;
      });
    }
    return modelPromise;
  };

  window.kidDetector = {
    load: async () => {
      await load();
    },

    // 写真全体を認識し、[{class, score}] の JSON 文字列を返す。
    // 候補の絞り込みは Dart 側で行う。
    detect: async (imageUrl) => {
      try {
        const model = await load();
        const image = new Image();
        image.src = imageUrl;
        await image.decode();
        const found = await model.detect(image, 20, 0.2);
        return JSON.stringify(found.map(({ class: name, score }) => ({ class: name, score })));
      } finally {
        URL.revokeObjectURL(imageUrl);
      }
    },
  };
})();
