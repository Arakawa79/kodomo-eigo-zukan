// 端末内の物体認識の窓口。重い処理は detect_worker.js（画面とは別のスレッド）で行うので、
// モデルの準備や認識の間も、映像やボタンは止まらない。
// パスは <base href> を基準にするので、サブパスで公開しても動く。
(() => {
  // 回線が止まったり処理が固まったりしても戻れるように、時間を区切る
  const LOAD_TIMEOUT_MS = 90000;
  const DETECT_TIMEOUT_MS = 28000;

  let worker = null;
  let loading = null;
  let sequence = 0;
  const pending = new Map();

  // 処理を捨てる。次に呼ばれたときに作り直す。
  const stop = (reason) => {
    if (worker) worker.terminate();
    worker = null;
    loading = null;
    for (const request of pending.values()) request.reject(new Error(reason));
    pending.clear();
  };

  const startWorker = () => {
    worker = new Worker(new URL('detect_worker.js?v=2', document.baseURI).href);
    worker.onmessage = ({ data }) => {
      const request = pending.get(data.id);
      if (!request) return;
      pending.delete(data.id);
      if (data.error) request.reject(new Error(data.error));
      else request.resolve(data.result);
    };
    worker.onerror = () => stop('認識の処理を起動できませんでした');
  };

  const call = (message, transfer, timeoutMs) =>
    new Promise((resolve, reject) => {
      if (!worker) startWorker();
      const id = ++sequence;
      const timer = setTimeout(() => stop('認識の処理が時間切れです'), timeoutMs);
      pending.set(id, {
        resolve: (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      });
      worker.postMessage({ id, ...message }, transfer);
    });

  const load = () => {
    if (!loading) {
      loading = call({ type: 'load' }, [], LOAD_TIMEOUT_MS).catch((error) => {
        stop(error.message);
        throw error;
      });
    }
    return loading;
  };

  window.kidDetector = {
    load: async () => {
      await load();
    },

    // 写真全体を認識し、[{class, score}] の JSON 文字列を返す。
    // 候補の絞り込みは Dart 側で行う。
    detect: async (imageUrl) => {
      try {
        await load();
        const image = await createImageBitmap(await (await fetch(imageUrl)).blob());
        try {
          return await call({ type: 'detect', image }, [image], DETECT_TIMEOUT_MS);
        } catch (error) {
          stop(error.message); // 描画機能が失われた場合なども、次は作り直す
          throw error;
        }
      } finally {
        URL.revokeObjectURL(imageUrl);
      }
    },
  };
})();
