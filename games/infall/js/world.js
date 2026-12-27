// INFALL. Produced by Jack Orville Rose Jr.
// Loads one stage: track, land, sky, scenery, sunlight and weather, ready to race on.
import * as THREE from 'three';
import { V3, clamp } from './util.js';
import { U, disposeTree } from './engine.js';
import { Track } from './track.js';
import { Terrain, lavaSea } from './terrain.js';
import { bakeTexture } from './textures.js';
import { furnish, scenery } from './props.js';
import { Kit } from './dlc/kit.js';
import { Weather, Trails, Sparks } from './fx.js';

export class World {
  constructor(engine, baker, stage, q) { this.e = engine; this.baker = baker; this.stage = stage; this.q = q; this.scene = new THREE.Scene(); }

  static async textures(engine, q, step) { // shared surface detail
    const size = q.level > 2 ? 2048 : q.level > 0 ? 1024 : 512, t = {}, list = [['road', 1.0], ['metal', .9], ['rock', 1.5], ['sand', .8], ['snow', .7], ['basalt', 1.5]];
    for (let i = 0; i < list.length; i++) { t[list[i][0]] = await bakeTexture(engine, list[i][0], size, list[i][1]); await step?.((i + 1) / list.length); }
    engine.renderer.setRenderTarget(null); return t;
  }

  async load(tex, step) {
    const { stage, scene, q } = this, S = stage.light;
    const sub = (a, b) => async f => step?.(a + (b - a) * f);
    this.sun = V3(...S.dir).normalize();
    this.track = new Track(stage.track); await step?.(.04);
    const size = q.level > 2 ? 1280 : q.level > 1 ? 1024 : q.level > 0 ? 768 : 512;
    this.sky = await this.baker.bake(stage.sky, size, sub(.04, .46));
    scene.background = this.sky.cube.texture; scene.environment = this.sky.env.texture; scene.environmentIntensity = S.env; scene.fog = new THREE.FogExp2(0, .0001);
    const l = this.light = new THREE.DirectionalLight(new THREE.Color(...S.col), S.i); l.castShadow = true; l.shadow.mapSize.set(q.shadow, q.shadow); l.shadow.bias = -.0006; l.shadow.normalBias = .09; l.shadow.radius = 2.2;
    const c = l.shadow.camera; c.left = c.bottom = -120; c.right = c.top = 120; c.near = 10; c.far = 900; scene.add(l, l.target);
    if (stage.land) { this.terrain = new Terrain(this.track, stage.land, tex, q); scene.add(await this.terrain.build(this.sun, sub(.46, .78))); }
    if (stage.lavaY != null) { this.lava = lavaSea(stage.lavaY, 26000, this.track.center.x, this.track.center.z); scene.add(this.lava); }
    await step?.(.80); scene.add(this.track.mesh(tex, q, { wet: stage.wet, mark: stage.mark, strip: stage.strip }));
    await step?.(.86); this.gear = furnish(this.track, tex, stage, q); scene.add(this.gear);
    await step?.(.90); scene.add(scenery(stage, this.track, this.terrain, tex, q)); if (stage.build) { this.kit = new Kit(this, tex); stage.build(this.kit); scene.add(this.kit.g); this.kit.finish(); } await step?.(.97);
    this.weather = new Weather(stage.weather, q.level > 1 ? 1 : q.level > 0 ? .7 : .4); scene.add(this.weather.mesh);
    this.trails = new Trails(12); this.sparks = new Sparks(); scene.add(this.trails.mesh, this.sparks.mesh);
    this.apply(); await this.e.compile(scene, new THREE.PerspectiveCamera(70, 1.7, 1, 30000)); await this.e.sync(); this.lightFrom(); await this.e.sync(); return this;
  }

  // Photograph the finished stage from the start line and light everything with it,
  // so paint and wet road reflect the real towers, cliffs and lava around them.
  lightFrom() {
    const r = this.e.renderer, f = this.track.at(60, Track.frame()), rt = new THREE.WebGLCubeRenderTarget(this.q.level > 1 ? 256 : 128, { type: THREE.HalfFloatType }), cc = new THREE.CubeCamera(1.5, 30000, rt), hide = [this.weather.mesh, this.trails.mesh, this.sparks.mesh];
    cc.position.copy(f.p).addScaledVector(f.u, 8); this.scene.add(cc); hide.forEach(o => (o.visible = false)); this.focusSun(cc.position, f.t); r.autoClear = true; cc.update(r, this.scene); r.autoClear = false; hide.forEach(o => (o.visible = true)); this.scene.remove(cc);
    this.env2 = this.baker.pm.fromCubemap(rt.texture); this.scene.environment = this.env2.texture; rt.dispose(); r.setRenderTarget(null);
  }

  apply() { // point the shared uniforms and grading at this stage
    const s = this.stage, p = this.e.post, C = a => new THREE.Color(...a);
    U.uFogCube.value = this.sky.fog.texture; U.uFogP.value.set(...s.fog); U.uFogGain.value = s.fogGain ?? 1; U.uSunDir.value.copy(V3(...s.sky.sun).normalize()); U.uAccent.value.copy(C(s.accent)); U.uAccent2.value.copy(C(s.accent2));
    p.exposure = s.post.exposure ?? 1; p.sat = s.post.sat ?? 1; p.contrast = s.post.contrast ?? 1; p.tint.set(...(s.post.tint ?? [1, 1, 1])); p.shaft = s.shaft != null ? s.shaft : ['shelf', 'hollow', 'cinder', 'ring'].includes(s.id) ? .55 : 0; p.vig = .3; p.bloom = .06; p.lift.set(0, 0, 0);
  }

  focusSun(p, fwd) { // keep the shadow window ahead of the camera, snapped to whole texels
    const l = this.light, c = l.shadow.camera, t = this._t ??= V3(), m = this._m ??= new THREE.Matrix4(), i = this._i ??= new THREE.Matrix4(), tx = (c.right - c.left) / this.q.shadow;
    t.copy(p).addScaledVector(fwd, 72); m.lookAt(this.sun, V3(), Math.abs(this.sun.y) > .98 ? V3(1, 0, 0) : V3(0, 1, 0)); i.copy(m).invert(); t.applyMatrix4(i); t.x = Math.round(t.x / tx) * tx; t.y = Math.round(t.y / tx) * tx; t.applyMatrix4(m);
    l.target.position.copy(t); l.position.copy(t).addScaledVector(this.sun, 460); l.updateMatrixWorld(); l.target.updateMatrixWorld();
  }
  tick(dt, race) { this.kit?.tick(dt, race); }
  ground(x, z) { return this.terrain ? this.terrain.height(x, z) : this.stage.floor ? this.stage.floor.y : -1e6; }
  lamps(n, go) { this.gear.userData.lamps.forEach((m, i) => { const on = go || i < n; m.uniforms.c.value.setRGB(...(go ? [.5, 9, 2.5] : on ? [12, .5, .2] : [.05, .01, .01])); }); }
  dispose() { disposeTree(this.scene); this.gear.userData.tx.dispose(); this.terrain?.dispose(); this.env2?.dispose(); this.sky.dispose(); this.light.shadow.map?.dispose(); this.scene.clear(); }
}
