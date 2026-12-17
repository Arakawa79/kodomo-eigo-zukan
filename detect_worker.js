// 同梱した TensorFlow.js と COCO-SSD（ml/）で認識する Web Worker。
// 画面とは別のスレッドで動く。パスはこのファイルの場所が基準。
let modelPromise = null;

const load = () => {
  if (!modelPromise) {
    modelPromise = (async () => {
      importScripts('ml/tf.min.js', 'ml/coco-ssd.min.js');
      return self.cocoSsd.load({
        base: 'lite_mobilenet_v2',
        modelUrl: new URL('ml/model.json', self.location.href).href,
      });
    })();
  }
  return modelPromise;
};

self.onmessage = async ({ data: { id, type, image } }) => {
  try {
    const model = await load();
    if (type !== 'detect') {
      self.postMessage({ id });
      return;
    }
    const found = await model.detect(image, 20, 0.2);
    image.close();
    const result = JSON.stringify(found.map(({ class: name, score }) => ({ class: name, score })));
    self.postMessage({ id, result });
  } catch (error) {
    self.postMessage({ id, error: String((error && error.message) || error) });
  }
};
