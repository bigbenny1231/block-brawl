import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { Texture, Vector3 } from '../lib/three.module.min.js';
import { CHAR_ORDER } from '../js/characters.js';
import { installBodies, hasFullBody } from '../js/v14/body-models.js';
import { DT, Fighter } from '../js/v14/fighter.js';

const finish = new Texture();
for (const [i, file] of ['fighter-detail.bin.gz', 'gammoth-sculpt.bin.gz'].entries()) {
  const asset = new URL('../art/v14/' + file, import.meta.url);
  const bodyBytes = gunzipSync(await readFile(asset));
  installBodies(bodyBytes.buffer.slice(bodyBytes.byteOffset, bodyBytes.byteOffset + bodyBytes.byteLength), finish,
    { replaceRoster: i === 0 });
}

const arena = { fighters: [] };
for (const id of CHAR_ORDER.filter(hasFullBody)) {
  const fighter = new Fighter(arena, 0, id, false, 'normal');
  arena.fighters = [fighter];
  fighter.grounded = true;
  if (id === 'gammoth') {
    const { body, head, legR } = fighter.rig;
    for (const mesh of [body, head.getObjectByName('sculpted-head-gammoth')]) {
      const coordinates = mesh.geometry.getAttribute('referenceUv');
      assert.equal(coordinates.count, mesh.geometry.getAttribute('position').count);
      assert(coordinates.normalized, 'Gammoth reference coordinates must be normalized');
    }
    assert(legR.position.y / fighter.c.h > .49, 'Gammoth lost the longer leg fit');
  }
  const { elbowR, elbowL, kneeR, kneeL, ankleR, ankleL, sole } = fighter.rig;
  for (const facing of [-1, 1]) {
    fighter.facing = facing;
    fighter.doAttack({ x: 0, y: -1 });
    fighter.stateT = fighter.move.hb[0].f0;
    fighter.captureRenderState();
    fighter.animate(DT, 0);
    // Reach IK may leave rotation around all three hinge axes. The next pose
    // has to recover even from a strike aimed across the body.
    for (const joint of [elbowR, elbowL, kneeR, kneeL]) {
      joint.rotateY(.53);
      joint.rotateZ(.36);
    }
    fighter.setState('idle');
    for (let frame = 0; frame < 18; frame++) {
      fighter.captureRenderState();
      fighter.animate(DT, frame * DT);
    }
    for (const joint of [elbowR, elbowL, kneeR, kneeL]) {
      assert(Math.abs(joint.rotation.y) < 1e-5 && Math.abs(joint.rotation.z) < 1e-5,
        id + ' retained strike twist in a hinge');
    }
    for (const foot of [ankleR, ankleL]) {
      const height = foot.getWorldPosition(new Vector3()).y;
      assert(Math.abs(height + sole.position.y) < .02, id + ' lost its ground contact');
    }
  }
}
console.log('Strike recovery and ground contact passed for every biped in both directions.');
