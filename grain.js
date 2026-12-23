/* Noise / Grain image hover (hover/001), KevinWalton. Shader Library
   Shader by Jan Kohlbach, MIT license: github.com/jankohlbach/real-world-shader
   Simplex noise: Copyright (C) 2011 Ashima Arts, MIT license: github.com/ashima/webgl-noise
   Drawn inside each photo's own frame, so rounded corners, overlaps and the header stay intact.
   Runs only while a photo is hovered; the real <img> is never hidden. */
(function () {
  var SELECTOR = ".mini-f, .hz-fig, .mentor-fig, .o-who-f, .cs-pic";
  var NOISE_DETAILS = 500, NOISE_SPREAD = 10, CIRCLE_RADIUS = 0.2, FALLOFF = 0.5;
  var ENTER = 600, MOUSE_LERP = 0.05, MAX_DPR = 2;

  var mm = window.matchMedia;
  if (!mm("(hover:hover) and (pointer:fine)").matches || mm("(prefers-reduced-motion: reduce)").matches) return;
  var boxes = document.querySelectorAll(SELECTOR);
  if (!boxes.length) return;

  var VERT = "attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}";
  var FRAG = [
    "precision highp float;varying vec2 v;uniform sampler2D t;uniform vec4 map;uniform vec2 m;uniform float a,e;",
    "vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;}vec2 mod289(vec2 x){return x-floor(x*(1./289.))*289.;}",
    "vec3 permute(vec3 x){return mod289(((x*34.)+10.)*x);}",
    "float snoise(vec2 v){const vec4 C=vec4(.211324865405187,.366025403784439,-.577350269189626,.024390243902439);",
    "vec2 i=floor(v+dot(v,C.yy));vec2 x0=v-i+dot(i,C.xx);vec2 i1=(x0.x>x0.y)?vec2(1.,0.):vec2(0.,1.);",
    "vec4 x12=x0.xyxy+C.xxzz;x12.xy-=i1;i=mod289(i);",
    "vec3 p=permute(permute(i.y+vec3(0.,i1.y,1.))+i.x+vec3(0.,i1.x,1.));",
    "vec3 m=max(.5-vec3(dot(x0,x0),dot(x12.xy,x12.xy),dot(x12.zw,x12.zw)),0.);m=m*m;m=m*m;",
    "vec3 x=2.*fract(p*C.www)-1.;vec3 h=abs(x)-.5;vec3 ox=floor(x+.5);vec3 a0=x-ox;",
    "m*=1.79284291400159-.85373472095314*(a0*a0+h*h);vec3 g;g.x=a0.x*x0.x+h.x*x0.y;g.yz=a0.yz*x12.xz+h.yz*x12.yw;",
    "return 130.*dot(m,g);}",
    "void main(){vec2 sq=vec2(1.,1./a);",
    "float d=distance(m*sq,(v*2.-1.)*sq);",
    "float k=smoothstep(" + CIRCLE_RADIUS.toFixed(3) + "," + (CIRCLE_RADIUS + FALLOFF).toFixed(3) + ",d);",
    "float n=snoise(v*sq*" + NOISE_DETAILS.toFixed(1) + ")*.01*" + NOISE_SPREAD.toFixed(1) + "*k*e;",
    "vec2 q=v+vec2(n,n*a);",
    "gl_FragColor=vec4(texture2D(t,map.xy+q*map.zw).rgb,1.);}"
  ].join("\n");

  var gl, glc, U, live = [], owner = null, raf = 0, last = 0, mouse = { x: 0, y: 0 };

  function init() {
    if (gl) return !gl.isContextLost();
    if (gl === null) return false;
    glc = document.createElement("canvas");
    glc.setAttribute("aria-hidden", "true");
    glc.style.cssText = "position:absolute;left:0;bottom:0;max-width:none;pointer-events:none;visibility:hidden";
    gl = glc.getContext("webgl", { alpha: false, antialias: false, powerPreference: "high-performance" });
    if (!gl) return false;
    var pr = gl.createProgram();
    [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]].forEach(function (s) {
      var o = gl.createShader(s[0]); gl.shaderSource(o, s[1]); gl.compileShader(o); gl.attachShader(pr, o);
    });
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { gl = null; return false; }
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(pr, "p");
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    U = {}; ["map", "m", "a", "e"].forEach(function (n) { U[n] = gl.getUniformLocation(pr, n); });
    return true;
  }

  function texture(s) {
    if (s.tex) return true;
    if (s.failed || !s.img.complete || !s.img.naturalWidth) return false;
    var x = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, x);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, s.img); }
    catch (err) { s.failed = true; gl.deleteTexture(x); return false; }
    [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(function (k) { gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); });
    [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(function (k) { gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); });
    s.tex = x; return true;
  }

  function ease(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }

  /* the hovered photo holds the WebGL canvas itself; a photo still easing out gets a copy */
  function draw(s, now, dt, force) {
    var b = s.box.getBoundingClientRect(), r = s.img.getBoundingClientRect();
    if (!b.width || !b.height) return;
    var p = Math.min(1, (now - s.t0) / ENTER);
    s.enter = s.from + (s.to - s.from) * ease(p);
    if (p >= 1 && !s.to) { s.done = true; return; }   /* fully eased out: back to the plain photo */
    var tx = ((mouse.x - b.left) / b.width) * 2 - 1, ty = 1 - ((mouse.y - b.top) / b.height) * 2;
    var k = s.fresh ? 1 : 1 - Math.pow(1 - MOUSE_LERP, dt * 60);
    if (s.to || s.fresh) { s.mx += (tx - s.mx) * k; s.my += (ty - s.my) * k; }
    s.fresh = false;

    var dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
    var w = Math.round(b.width * dpr), h = Math.round(b.height * dpr);
    var key = [s.enter.toFixed(4), s.mx.toFixed(3), s.my.toFixed(3), w, h, (r.left - b.left).toFixed(1), (r.top - b.top).toFixed(1)].join();
    if (s === owner && !force && key === s.key) return;   /* nothing moved: keep the last frame */
    s.key = key;
    if (glc.width < w || glc.height < h) {
      glc.width = Math.max(glc.width, w); glc.height = Math.max(glc.height, h);
    }
    if (s === owner) { glc.style.width = glc.width / dpr + "px"; glc.style.height = glc.height / dpr + "px"; }

    /* where the photo sits in its frame: object-fit cover, object-position and the scroll drift */
    var nw = s.img.naturalWidth, nh = s.img.naturalHeight, c = Math.max(r.width / nw, r.height / nh);
    var iw = nw * c, ih = nh * c;
    var ix = r.left - b.left + (r.width - iw) * s.px, iy = r.top - b.top + (r.height - ih) * s.py;
    var sx = b.width / iw, sy = b.height / ih;

    gl.viewport(0, 0, w, h);
    gl.bindTexture(gl.TEXTURE_2D, s.tex);
    gl.uniform4f(U.map, -ix / iw, 1 - (b.height - iy) / ih, sx, sy);
    gl.uniform2f(U.m, s.mx, s.my);
    gl.uniform1f(U.a, b.width / b.height);
    gl.uniform1f(U.e, s.enter);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (s === owner) { glc.style.visibility = "visible"; if (s.cv) s.cv.style.visibility = "hidden"; }
    else {
      if (!s.cv) {
        s.cv = document.createElement("canvas"); s.cv.setAttribute("aria-hidden", "true");
        s.cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
        s.ctx = s.cv.getContext("2d", { alpha: false });
        s.img.insertAdjacentElement("afterend", s.cv);
      }
      if (s.cv.width !== w || s.cv.height !== h) { s.cv.width = w; s.cv.height = h; }
      s.ctx.drawImage(glc, 0, glc.height - h, w, h, 0, 0, w, h);
      s.cv.style.visibility = "visible";
    }
  }

  function frame(now) {
    var dt = Math.min(0.1, (now - last) / 1000) || 1 / 60; last = now;
    if (gl.isContextLost()) { live.forEach(stop); live = []; raf = 0; return; }
    var others = live.filter(function (s) { return s !== owner; });
    others.forEach(function (s) { draw(s, now, dt); });
    if (owner && live.indexOf(owner) >= 0) draw(owner, now, dt, others.length > 0);
    live = live.filter(function (s) { if (s.done) stop(s); return !s.done; });
    raf = live.length ? requestAnimationFrame(frame) : 0;
  }
  function stop(s) {
    if (s.cv) s.cv.style.visibility = "hidden";
    if (s === owner) glc.style.visibility = "hidden";
    s.done = true;
  }
  function take(s) {
    if (owner === s) return;
    var old = owner; owner = s; s.key = "";
    if (old && live.indexOf(old) >= 0) draw(old, performance.now(), 1 / 60);
    glc.style.visibility = "hidden";
    s.img.insertAdjacentElement("afterend", glc);
    if (s.cv) s.img.insertAdjacentElement("afterend", s.cv);
  }

  function go(s, to) {
    s.from = s.enter; s.to = to; s.t0 = performance.now();
    if (to && live.indexOf(s) < 0) { s.done = false; s.fresh = true; live.push(s); }
    if (live.length && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  }

  Array.prototype.forEach.call(boxes, function (box) {
    var img = box.querySelector("img");
    if (!img) return;
    var s = { box: box, img: img, enter: 0, from: 0, to: 0, mx: 0, my: 0 };
    box.style.pointerEvents = "auto";
    box.addEventListener("pointerenter", function (ev) {
      if (ev.pointerType !== "mouse" || !init() || !texture(s)) return;
      mouse.x = ev.clientX; mouse.y = ev.clientY;
      if (s.px === undefined) {
        if (getComputedStyle(box).position === "static") box.style.position = "relative";
        var o = getComputedStyle(img).objectPosition.split(" ");
        s.px = parseFloat(o[0]) / 100; s.py = parseFloat(o[1]) / 100;
      }
      take(s); go(s, 1);
    });
    box.addEventListener("pointerleave", function () { if (s.to) go(s, 0); });
  });
  window.addEventListener("pointermove", function (ev) { mouse.x = ev.clientX; mouse.y = ev.clientY; }, { passive: true });
})();
