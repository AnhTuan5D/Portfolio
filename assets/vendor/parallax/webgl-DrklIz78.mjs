import{p as e,y as t}from"./src-CllLZgu5.mjs";function n(n){let r=n.getContext(`webgl`,{alpha:!0,antialias:!1,depth:!1,premultipliedAlpha:!1});if(!r)throw Error(`No WebGL context is available.`);let i=r.createProgram(),a=r.createBuffer(),o=r.createTexture(),s=r.createTexture(),c=()=>{r.isContextLost()||(r.useProgram(null),r.deleteProgram(i),r.deleteBuffer(a),r.deleteTexture(o),r.deleteTexture(s),r.getExtension(`WEBGL_lose_context`)?.loseContext())};try{if(!i||!a||!o||!s)throw Error(`Could not allocate WebGL resources.`);for(let[e,t]of[[r.VERTEX_SHADER,`
attribute vec2 position;
void main() {
  gl_Position = vec4(position, 0.0, 1.0);
}`],[r.FRAGMENT_SHADER,`
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D colour;
uniform sampler2D nearness;
uniform vec2 resolution, fitScale, fitOffset, shift;
uniform float zoom, focus;
uniform bool depthView;
void main() {
  vec2 uv = gl_FragCoord.xy / resolution;
  uv.y = 1.0 - uv.y;
  vec2 image = uv * fitScale + fitOffset;
  if (any(lessThan(image, vec2(0.0))) || any(greaterThan(image, vec2(1.0)))) {
    gl_FragColor = vec4(0.0);
    return;
  }
  vec2 centre = (image - 0.5) * zoom + 0.5;
  vec2 source = centre;
  if (any(notEqual(shift, vec2(0.0)))) {
    vec2 previous = centre - shift * (1.0 - focus);
    float previousGap = texture2D(nearness, previous).r - 1.0;
    for (int i = 1; i <= 12; i++) {
      float layer = 1.0 - float(i) / 12.0;
      vec2 candidate = centre - shift * (layer - focus);
      float gap = texture2D(nearness, candidate).r - layer;
      if (gap >= 0.0) {
        float fraction = -previousGap / max(gap - previousGap, 0.00001);
        source = mix(previous, candidate, fraction);
        break;
      }
      previous = candidate;
      previousGap = gap;
    }
  }
  gl_FragColor = depthView ? vec4(vec3(texture2D(nearness, source).r), 1.0) : texture2D(colour, source);
}`]]){let n=r.createShader(e);if(!n)throw Error(`Could not allocate a WebGL shader.`);r.shaderSource(n,t),r.compileShader(n),r.attachShader(i,n),r.deleteShader(n)}if(r.linkProgram(i),!r.getProgramParameter(i,r.LINK_STATUS))throw Error(r.getProgramInfoLog(i)||`Could not link the WebGL parallax program.`);r.useProgram(i),r.bindBuffer(r.ARRAY_BUFFER,a),r.bufferData(r.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),r.STATIC_DRAW);let l=r.getAttribLocation(i,`position`);r.enableVertexAttribArray(l),r.vertexAttribPointer(l,2,r.FLOAT,!1,0,0),r.pixelStorei(r.UNPACK_ALIGNMENT,1);for(let[e,t,n]of[[0,`colour`,o],[1,`nearness`,s]])r.activeTexture(r.TEXTURE0+e),r.bindTexture(r.TEXTURE_2D,n),r.texParameteri(r.TEXTURE_2D,r.TEXTURE_MIN_FILTER,r.LINEAR),r.texParameteri(r.TEXTURE_2D,r.TEXTURE_MAG_FILTER,r.LINEAR),r.texParameteri(r.TEXTURE_2D,r.TEXTURE_WRAP_S,r.CLAMP_TO_EDGE),r.texParameteri(r.TEXTURE_2D,r.TEXTURE_WRAP_T,r.CLAMP_TO_EDGE),r.uniform1i(r.getUniformLocation(i,t),e);let u=e=>r.getUniformLocation(i,e),d=u(`resolution`),f=u(`fitScale`),p=u(`fitOffset`),m=u(`shift`),h=u(`zoom`),g=u(`focus`),_=u(`depthView`),v=1;return{setDepth(e){let[n,i]=e.colourSize,a=t(e.nearness,...e.depthSize);if(r.activeTexture(r.TEXTURE0),r.texImage2D(r.TEXTURE_2D,0,r.RGBA,n,i,0,r.RGBA,r.UNSIGNED_BYTE,e.rgba),r.activeTexture(r.TEXTURE1),r.texImage2D(r.TEXTURE_2D,0,r.LUMINANCE,a.width,a.height,0,r.LUMINANCE,r.UNSIGNED_BYTE,a.data),r.getError()!==r.NO_ERROR||r.isContextLost())throw Error(`Could not upload the photo and depth map to WebGL.`);v=n/i},resize([e,t]){let i=Math.min(2,Math.max(1,window.devicePixelRatio)),a=Math.max(1,Math.round(e*i)),o=Math.max(1,Math.round(t*i));n.width!==a&&(n.width=a),n.height!==o&&(n.height=o),r.viewport(0,0,r.drawingBufferWidth,r.drawingBufferHeight),r.uniform2f(d,r.drawingBufferWidth,r.drawingBufferHeight)},draw(t){if(r.isContextLost())throw Error(`The WebGL context was lost.`);let{fit:n,pointer:[i,a],strength:o}=t;r.uniform2f(f,...n.scale),r.uniform2f(p,...n.offset),r.uniform2f(m,-i*o/v,-a*o),r.uniform1f(h,e(t.zoom??`auto`,t.pointer,o,t.focus,v)),r.uniform1f(g,t.focus),r.uniform1i(_,Number(t.depthView)),r.drawArrays(r.TRIANGLES,0,3)},dispose:c}}catch(e){throw c(),e}}export{n as createWebGLRenderer};