import { bakeLight } from './light.js';
import * as THREE from 'three';

// Flatten rigid parts directly into a single vertex buffer in the parent's space.
export function batch(parent, parts, baked = false) {
  parent.updateWorldMatrix(true, !baked);
  const inverse = parent.matrixWorld.clone().invert();
  const count = parts.reduce((n, {geometry:g}) => n + (g.index ?? g.attributes.position).count, 0);
  const pos = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const point = new THREE.Vector3(), matrix = new THREE.Matrix4();
  let cursor = 0;
  for (const part of parts) {
    const {index, attributes} = part.geometry;
    matrix.multiplyMatrices(inverse, part.matrixWorld);
    for(let j=0; j<(index ?? attributes.position).count; j++) {
      point.fromBufferAttribute(attributes.position,index ? index.getX(j) : j).applyMatrix4(matrix);
      point.toArray(pos,cursor);
      part.material.color.toArray(colors,cursor);
      cursor+=3;
    }
    part.removeFromParent();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos,3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  if (baked) bakeLight(geometry);
  const combined = new THREE.Mesh(geometry, baked ? prelit : paint);
  combined.receiveShadow = true;
  parent.add(combined);
  return combined;
}

const paint = new THREE.MeshLambertMaterial({vertexColors:true});

const prelit = new THREE.MeshBasicMaterial({vertexColors:true});
