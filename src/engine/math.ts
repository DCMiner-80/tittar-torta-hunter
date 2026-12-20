// Core 3D vector & quaternion math utilities for deterministic 60 Hz flight physics.

export type Vec3 = [number, number, number]
/** Quaternion stored as [x, y, z, w]. */
export type Quat = [number, number, number, number]

export const DEG2RAD = Math.PI / 180
export const RAD2DEG = 180 / Math.PI

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1), 0, 1)
  return t * t * (3 - 2 * t)
}

export function v3Add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}

export function v3Sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

export function v3Scale(a: Vec3, s: number): Vec3 {
  return [a[0] * s, a[1] * s, a[2] * s]
}

export function v3Dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

export function v3Cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ]
}

export function v3LenSq(a: Vec3): number {
  return a[0] * a[0] + a[1] * a[1] + a[2] * a[2]
}

export function v3Len(a: Vec3): number {
  return Math.sqrt(v3LenSq(a))
}

export function v3Dist(a: Vec3, b: Vec3): number {
  const dx = a[0] - b[0]
  const dy = a[1] - b[1]
  const dz = a[2] - b[2]
  return Math.sqrt(dx * dx + dy * dy + dz * dz)
}

export function v3DistSq(a: Vec3, b: Vec3): number {
  const dx = a[0] - b[0]
  const dy = a[1] - b[1]
  const dz = a[2] - b[2]
  return dx * dx + dy * dy + dz * dz
}

export function v3Norm(a: Vec3): Vec3 {
  const l = v3Len(a)
  if (l < 1e-8) return [0, 0, -1]
  return [a[0] / l, a[1] / l, a[2] / l]
}

export function v3Lerp(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

export function qIdentity(): Quat {
  return [0, 0, 0, 1]
}

export function qNorm(q: Quat): Quat {
  const l = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3])
  if (l < 1e-8) return [0, 0, 0, 1]
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]
}

export function qMul(a: Quat, b: Quat): Quat {
  const ax = a[0], ay = a[1], az = a[2], aw = a[3]
  const bx = b[0], by = b[1], bz = b[2], bw = b[3]
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ]
}

export function qFromAxisAngle(axis: Vec3, rad: number): Quat {
  const half = rad * 0.5
  const s = Math.sin(half)
  const n = v3Norm(axis)
  return [n[0] * s, n[1] * s, n[2] * s, Math.cos(half)]
}

/** Rotates vector v by unit quaternion q. */
export function qRotateVec(q: Quat, v: Vec3): Vec3 {
  const qx = q[0], qy = q[1], qz = q[2], qw = q[3]
  const vx = v[0], vy = v[1], vz = v[2]
  const tx = 2 * (qy * vz - qz * vy)
  const ty = 2 * (qz * vx - qx * vz)
  const tz = 2 * (qx * vy - qy * vx)
  return [
    vx + qw * tx + (qy * tz - qz * ty),
    vy + qw * ty + (qz * tx - qx * tz),
    vz + qw * tz + (qx * ty - qy * tx),
  ]
}

/** Local jet forward (-Z), up (+Y), right (+X) in world coordinates. */
export function qForward(q: Quat): Vec3 {
  return qRotateVec(q, [0, 0, -1])
}

export function qUp(q: Quat): Vec3 {
  return qRotateVec(q, [0, 1, 0])
}

export function qRight(q: Quat): Vec3 {
  return qRotateVec(q, [1, 0, 0])
}

/** Builds a quaternion facing `forward` (-Z local) with `worldUp` reference. */
export function qLookRotation(forward: Vec3, worldUp: Vec3 = [0, 1, 0]): Quat {
  const f = v3Norm(forward)
  let r = v3Cross(f, worldUp)
  if (v3LenSq(r) < 1e-6) {
    r = v3Cross(f, [1, 0, 0])
  }
  r = v3Norm(r)
  const u = v3Cross(r, f)
  // Basis matrix columns: X = r, Y = u, Z = -f
  const m00 = r[0], m01 = u[0], m02 = -f[0]
  const m10 = r[1], m11 = u[1], m12 = -f[1]
  const m20 = r[2], m21 = u[2], m22 = -f[2]
  const trace = m00 + m11 + m22
  let x: number, y: number, z: number, w: number
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1)
    w = 0.25 / s
    x = (m21 - m12) * s
    y = (m02 - m20) * s
    z = (m10 - m01) * s
  } else if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22)
    w = (m21 - m12) / s
    x = 0.25 * s
    y = (m01 + m10) / s
    z = (m02 + m20) / s
  } else if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22)
    w = (m02 - m20) / s
    x = (m01 + m10) / s
    y = 0.25 * s
    z = (m12 + m21) / s
  } else {
    const s = 2 * Math.sqrt(1 + m22 - m00 - m11)
    w = (m10 - m01) / s
    x = (m02 + m20) / s
    y = (m12 + m21) / s
    z = 0.25 * s
  }
  return qNorm([x, y, z, w])
}

export function qSlerp(a: Quat, b: Quat, t: number): Quat {
  let bx = b[0], by = b[1], bz = b[2], bw = b[3]
  let cosHalf = a[0] * bx + a[1] * by + a[2] * bz + a[3] * bw
  if (cosHalf < 0) {
    bx = -bx; by = -by; bz = -bz; bw = -bw
    cosHalf = -cosHalf
  }
  if (cosHalf >= 0.9995) {
    return qNorm([
      a[0] + (bx - a[0]) * t,
      a[1] + (by - a[1]) * t,
      a[2] + (bz - a[2]) * t,
      a[3] + (bw - a[3]) * t,
    ])
  }
  const half = Math.acos(clamp(cosHalf, -1, 1))
  const sinHalf = Math.sqrt(1 - cosHalf * cosHalf)
  const rA = Math.sin((1 - t) * half) / sinHalf
  const rB = Math.sin(t * half) / sinHalf
  return [
    a[0] * rA + bx * rB,
    a[1] * rA + by * rB,
    a[2] * rA + bz * rB,
    a[3] * rA + bw * rB,
  ]
}

/** Extract heading (0..360 deg), pitch (rad), and roll/bank (rad) from jet orientation. */
export function extractFlightAngles(q: Quat): { headingDeg: number; pitchRad: number; rollRad: number } {
  const fwd = qForward(q)
  const right = qRight(q)
  const up = qUp(q)
  const pitchRad = Math.asin(clamp(fwd[1], -1, 1))
  const headingRad = Math.atan2(fwd[0], -fwd[2])
  const headingDeg = ((headingRad * RAD2DEG) % 360 + 360) % 360
  const rollRad = Math.atan2(right[1], up[1])
  return { headingDeg, pitchRad, rollRad }
}

/**
 * First-order ballistic lead intercept point for Vulcan 20mm rotary cannon.
 * Returns world point where shooter should aim so projectile of speed `bulletSpeed` hits target.
 */
export function computeLeadPoint(
  shooterPos: Vec3,
  shooterVel: Vec3,
  targetPos: Vec3,
  targetVel: Vec3,
  bulletSpeed: number,
): { point: Vec3; flightTime: number } {
  const relPos = v3Sub(targetPos, shooterPos)
  const relVel = v3Sub(targetVel, shooterVel)
  const a = v3Dot(relVel, relVel) - bulletSpeed * bulletSpeed
  const b = 2 * v3Dot(relPos, relVel)
  const c = v3Dot(relPos, relPos)

  let t = v3Len(relPos) / Math.max(100, bulletSpeed)
  if (Math.abs(a) < 1e-4) {
    if (Math.abs(b) > 1e-4) {
      const linT = -c / b
      if (linT > 0) t = linT
    }
  } else {
    const disc = b * b - 4 * a * c
    if (disc >= 0) {
      const sqrtD = Math.sqrt(disc)
      const t1 = (-b - sqrtD) / (2 * a)
      const t2 = (-b + sqrtD) / (2 * a)
      const best = t1 > 0 && t2 > 0 ? Math.min(t1, t2) : t1 > 0 ? t1 : t2 > 0 ? t2 : t
      if (best > 0) t = best
    }
  }
  t = clamp(t, 0.02, 2.6)
  return {
    point: v3Add(targetPos, v3Scale(targetVel, t)),
    flightTime: t,
  }
}

/** Deterministic fast PRNG (Mulberry32) for reproducible headless tests & maps. */
export function createRng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Compact quantization for 12 Hz relay packets (keeps 12-jet frames well below 12 KiB). */
export function quantizeQuat(q: Quat): [number, number, number, number] {
  const n = qNorm(q)
  return [
    Math.round(n[0] * 1000),
    Math.round(n[1] * 1000),
    Math.round(n[2] * 1000),
    Math.round(n[3] * 1000),
  ]
}

export function dequantizeQuat(q: [number, number, number, number]): Quat {
  return qNorm([q[0] / 1000, q[1] / 1000, q[2] / 1000, q[3] / 1000])
}
