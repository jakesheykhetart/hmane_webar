/* HMANE Central Portal — floor detection (prototype, 2026-12-16)
 *
 * About once a second, a frame from the live camera goes through a small image model
 * (MobileNet v2, in assets/floor-model/) and a classifier trained on views of each floor
 * (floor-classifier.json). The floor only changes after several confident answers in a row.
 * A recognised object is definite proof of its floor and overrides the classifier.
 *
 *   ?floor=2   forces a floor (testing). ?debug=1 shows the classifier's guess.
 *
 * Exposes window.HMANE_FLOOR = { floor, state, probs, onChange, start(videoGetter), stop(), sawObject(obj) }
 */
(function () {
  const CFG = window.HMANE_CONFIG, FC = CFG.floors || {};
  const params = new URLSearchParams(location.search);
  const forced = parseInt(params.get('floor'), 10);

  const F = window.HMANE_FLOOR = {
    floor: Number.isFinite(forced) ? forced : null,   // null = not known yet
    forced: Number.isFinite(forced),
    source: Number.isFinite(forced) ? 'url' : null,    // 'url' | 'model' | 'object'
    probs: null,                                       // latest averaged probabilities, by floor number
    ready: false, error: null,
    onChange: null,                                    // (floor, source) => void
    _timer: null, _hist: [], _streak: { floor: null, n: 0 }, _objectUntil: 0,

    _set(floor, source) {
      if (floor === this.floor) { this.source = source; return; }
      this.floor = floor; this.source = source;
      this.onChange && this.onChange(floor, source);
    },

    // A recognised object proves which floor the visitor is on
    sawObject(obj) {
      if (this.forced || !obj || !obj.floor) return;
      this._objectUntil = performance.now() + (FC.objectHoldMs ?? 20000);
      this._hist = []; this._streak = { floor: obj.floor, n: FC.confirmFrames ?? 3 };
      this._set(obj.floor, 'object');
    },

    async _load() {
      if (this._loading) return this._loading;
      this._loading = (async () => {
        const tf = window.tf;
        if (!tf) throw new Error('tfjs not loaded');
        try { await tf.setBackend('webgl'); } catch (e) {}
        await tf.ready();
        const [model, head] = await Promise.all([
          tf.loadGraphModel(FC.model || 'assets/floor-model/model.json'),
          fetch(FC.classifier || 'assets/floor-model/floor-classifier.json').then(r => r.json())
        ]);
        this._model = model; this._head = head;
        this._W = tf.tensor2d(head.W, [head.W.length / head.classes.length, head.classes.length]);   // [d, k]
        this._b = tf.tensor1d(head.b);
        this._mu = tf.tensor1d(head.mean); this._sd = tf.tensor1d(head.std);
        this._canvas = document.createElement('canvas');
        this._canvas.width = this._canvas.height = head.size || 160;
        this._ctx = this._canvas.getContext('2d', { willReadFrequently: true });
        this.ready = true;
      })().catch(e => { this.error = e; console.warn('Floor detection unavailable:', e); });
      return this._loading;
    },

    _classify(video) {
      const tf = window.tf, S = this._canvas.width;
      if (!video || !video.videoWidth || video.readyState < 2) return null;
      // Whole camera frame, squeezed to a square (the classifier was trained the same way)
      this._ctx.drawImage(video, 0, 0, S, S);
      // Skip frames with almost nothing in them (lens covered, pointing at a blank wall or the floor):
      // the classifier has no "don't know" answer, so it would still pick a floor.
      const px = this._ctx.getImageData(0, 0, S, S).data;
      let sum = 0, sq = 0, n = 0;
      for (let i = 0; i < px.length; i += 16) { const g = (px[i] + px[i + 1] + px[i + 2]) / 3; sum += g; sq += g * g; n++; }
      const sd = Math.sqrt(Math.max(0, sq / n - (sum / n) ** 2));
      if (sd < (FC.minContrast ?? 14)) return null;
      return tf.tidy(() => {
        const x = tf.browser.fromPixels(this._canvas).toFloat().div(255).expandDims(0);
        let e = this._model.predict(x);
        if (Array.isArray(e)) e = e[0];
        e = e.reshape([1, -1]).sub(this._mu).div(this._sd);
        return tf.softmax(e.matMul(this._W).add(this._b)).dataSync().slice();
      });
    },

    _step(getVideo) {
      if (document.hidden || !this.ready) return;
      const p = this._classify(getVideo());
      if (!p) return;
      const classes = this._head.classes;           // floor numbers, e.g. [1, 2, 3]
      const N = FC.averageFrames ?? 4;
      this._hist.push(p); if (this._hist.length > N) this._hist.shift();
      const avg = classes.map((_, k) => this._hist.reduce((s, h) => s + h[k], 0) / this._hist.length);
      this.probs = Object.fromEntries(classes.map((c, k) => [c, avg[k]]));
      if (performance.now() < this._objectUntil) return;   // a recognised object outranks the model for a while
      let best = 0; for (let k = 1; k < avg.length; k++) if (avg[k] > avg[best]) best = k;
      const conf = avg[best], floor = classes[best];
      if (conf < (FC.minConfidence ?? 0.7)) { this._streak = { floor: null, n: 0 }; return; }
      this._streak = this._streak.floor === floor ? { floor, n: this._streak.n + 1 } : { floor, n: 1 };
      if (this._streak.n >= (FC.confirmFrames ?? 3)) this._set(floor, 'model');
    },

    async start(getVideo) {
      if (this.forced) { this.onChange && this.onChange(this.floor, 'url'); return; }
      if (this._timer) return;
      await this._load();
      if (!this.ready || this._timer) return;
      this._timer = setInterval(() => { try { this._step(getVideo); } catch (e) { console.warn('floor step', e); } }, FC.everyMs ?? 1000);
    },
    stop() { clearInterval(this._timer); this._timer = null; this._hist = []; }
  };
})();
