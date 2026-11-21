#!/usr/bin/env python3
"""Build the cabin avatar as a self-contained, texture-free glTF 2.0 asset.

Run with Python 3.9+ from any directory. Dimensions are meters, +Y up and
+Z forward. Geometry, materials, joint weights and motion are authored here.
"""

import argparse
from collections import defaultdict
import json
import math
from pathlib import Path
import struct

TAU = 2 * math.pi
ZERO = (0, 0, 0)
IDENTITY = (0, 0, 0, 1)


def add(a, b):
    return tuple(x + y for x, y in zip(a, b))


def sub(a, b):
    return tuple(x - y for x, y in zip(a, b))


def scale(a, s):
    return tuple(x * s for x in a)


def mix(a, b, t):
    return add(a, scale(sub(b, a), t))


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def cross(a, b):
    x, y, z = a
    u, v, w = b
    return y * w - z * v, z * u - x * w, x * v - y * u


def length(p):
    return math.sqrt(dot(p, p))


def unit(p):
    magnitude = length(p)
    return scale(p, 1 / magnitude) if magnitude > 1e-10 else ZERO


def clamp(x, lo=0.0, hi=1.0):
    return min(hi, max(lo, x))


def ease(t):
    t = clamp(t)
    return t * t * (3 - 2 * t)


def around(axis, angle):
    return (*scale(axis, math.sin(angle / 2)), math.cos(angle / 2))


def pitch(angle):
    return around((1, 0, 0), angle)


def yaw(angle):
    return around((0, 1, 0), angle)


def roll(angle):
    return around((0, 0, 1), angle)


def combine(a, b):
    v, w = a[:3], a[3]
    u, s = b[:3], b[3]
    return (*add(add(scale(v, s), scale(u, w)), cross(v, u)), w * s - dot(v, u))


def inverse(q):
    return (*scale(q[:3], -1), q[3])


def rotate(q, v):
    t = scale(cross(q[:3], v), 2)
    return add(v, add(scale(t, q[3]), cross(q[:3], t)))


def point_toward(rest, aim):
    a, b = unit(rest), unit(aim)
    if dot(a, b) < -.9999:
        axis = unit(cross(a, (0, 0, 1)))
        return around(axis, math.pi)
    return unit((*cross(a, b), 1 + dot(a, b)))


def turns(a, b, t):
    if dot(a, b) < 0:
        b = scale(b, -1)
    return unit(mix(a, b, t))


def sample(points, factor):
    i = min(len(points) - 2, int(factor))
    a, b, c, d = points[max(0, i - 1)], points[i], points[i + 1], points[min(i + 2, len(points) - 1)]
    t = factor - i
    return tuple(
        .5 * (2 * q + (-p + r) * t + (2 * p - 5 * q + 4 * r - s) * t * t +
              (-p + 3 * q - 3 * r + s) * t * t * t)
        for p, q, r, s in zip(a, b, c, d)
    )


BONES = {}


def bone(name, parent, x, y, z=0):
    BONES[name] = (parent, (x, y, z))


bone('root', None, 0, 0)
bone('hips', 'root', 0, .738)
bone('spine', 'hips', 0, .863)
bone('neck', 'spine', 0, 1.065)
bone('head', 'neck', 0, 1.134)
for sign, side in [(-1, 'R'), (1, 'L')]:
    bone('shoulder.' + side, 'spine', sign * .167, 1.015)
    bone('elbow.' + side, 'shoulder.' + side, sign * .231, .833, .015)
    bone('hand.' + side, 'elbow.' + side, sign * .243, .684, .033)
    bone('thigh.' + side, 'hips', sign * .091, .738, -.007)
    bone('shin.' + side, 'thigh.' + side, sign * .109, .496, .03)
    bone('foot.' + side, 'shin.' + side, sign * .114, .116, .006)
BONE_INDEX = {name: i for i, name in enumerate(BONES)}


def at(name):
    return BONES[name][1]


def rigid(name):
    return lambda _p: ((BONE_INDEX[name], 1),)


def blend(lower, upper, axis, low, high):
    def weights(p):
        t = ease((p[axis] - low) / (high - low))
        return ((BONE_INDEX[lower], 1 - t), (BONE_INDEX[upper], t))
    return weights


def trousers_weights(side, p):
    hip = ease((p[1] - .678) / .10)
    thigh = ease((p[1] - .442) / .108)
    return ((BONE_INDEX['hips'], hip), (BONE_INDEX['thigh.' + side], (1 - hip) * thigh),
            (BONE_INDEX['shin.' + side], (1 - hip) * (1 - thigh)))


def sleeve_weights(side, p):
    arms = blend('elbow.' + side, 'shoulder.' + side, 1, .766, .899)(p)
    torso = ease((p[1] - .96) / .095) * (1 - ease((abs(p[0]) - .13) / .13))
    return tuple((i, w * (1 - torso)) for i, w in arms) + ((BONE_INDEX['spine'], torso),)


MATERIALS = []
PARTS = defaultdict(lambda: [[], [], [], [], []])


def material(name, color, roughness=.74, metal=0):
    def linear(hex_pair):
        c = int(hex_pair, 16) / 255
        return c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    entry = {'name': name, 'pbrMetallicRoughness': {
        'baseColorFactor': [*(linear(color[i:i + 2]) for i in (0, 2, 4)), 1],
        'metallicFactor': metal, 'roughnessFactor': roughness,
    }}
    MATERIALS.append(entry)
    return len(MATERIALS) - 1


SKIN = material('暖杏肤色', 'eab391', .59)
SKIN_SHADE = material('耳廓与唇色', 'b87663', .61)
HAIR = material('墨棕发底', '302631', .65)
HAIR_LIGHT = material('深栗发束', '3d303a', .59)
HAIR_DARK = material('深棕发束', '332834', .63)
HAIR_SEAM = material('发束纹理', '4a3841', .69)
DARK = material('睫毛与瞳孔', '221b2a', .53)
WHITE = material('眼白与高光', 'f5e9df', .40)
IRIS = material('鸢紫虹膜', '7546ad', .43)
IRIS_LIGHT = material('虹膜底光', 'aa7dc9', .40)
DENIM = material('浅蓝牛仔外套', '92add0', .85)
JEANS = material('浅蓝牛仔裤', '819dbf', .87)
DENIM_EDGE = material('牛仔接缝', '627d9f', .85)
DENIM_LIGHT = material('卷边牛仔', 'a8bad0', .86)
THREAD = material('棉线与坯布', 'd9c8b6', .87)
GOLD = material('芥黄连帽衫', 'e8a93d', .86)
GOLD_DARK = material('连帽衫织缝', 'be812e', .85)
BUTTON = material('黄铜纽扣', 'c5a274', .45, .24)
SHOE = material('米白鞋面', 'ede8df', .81)
SOLE = material('暖灰橡胶', 'c9bcb1', .92)


def mesh(material_index, vertices, triangles, weights):
    points, normals, indices, joints, blends = PARTS[material_index]
    base = len(points)
    smooth = [ZERO for _ in vertices]
    for i, j, k in triangles:
        normal = cross(sub(vertices[j], vertices[i]), sub(vertices[k], vertices[i]))
        for vertex in (i, j, k):
            smooth[vertex] = add(smooth[vertex], normal)
        indices.extend((base + i, base + j, base + k))
    for p in vertices:
        influence = [(i, w) for i, w in weights(p) if w > .00001]
        total = sum(w for _, w in influence)
        influence.extend([(0, 0)] * (4 - len(influence)))
        joints.append(tuple(i for i, _ in influence))
        blends.append(tuple(w / total for _, w in influence))
    points.extend(vertices)
    normals.extend(unit(n) for n in smooth)


def rings(mat, points, count, weights, closed=True, caps=True):
    vertices = [p for row in points for p in row]
    triangles = []
    for row in range(len(points) - 1):
        for k in range(count if closed else count - 1):
            a = row * count + k
            b = row * count + (k + 1) % count
            triangles.extend(((a, b, b + count), (a, b + count, a + count)))
    if closed and caps:
        for row, reverse in [(0, True), (len(points) - 1, False)]:
            center = len(vertices)
            vertices.append(scale(tuple(map(sum, zip(*points[row]))), 1 / count))
            for k in range(count):
                a, b = row * count + k, row * count + (k + 1) % count
                triangles.append((center, b, a) if reverse else (center, a, b))
    mesh(mat, vertices, triangles, weights)


def profile(mat, rows, weights, divisions=22, steps=3, gap=0, squareness=1):
    shape = []
    for i in range((len(rows) - 1) * steps + 1):
        y, x, z, width, depth = sample(rows, i / steps)
        points = []
        for j in range(divisions):
            angle = gap + (TAU - 2 * gap) * j / (divisions - bool(gap))
            sx, sz = math.sin(angle), math.cos(angle)
            points.append((x + math.copysign(abs(sx) ** squareness, sx) * max(.0008, width),
                           y, z + math.copysign(abs(sz) ** squareness, sz) * max(.0008, depth)))
        shape.append(points)
    rings(mat, shape, divisions, weights, not gap)


def surface(mat, center, radii, weights, divisions=18, rows=9, orientation=IDENTITY):
    points = []
    for row in range(1, rows):
        latitude = math.pi * (row / rows - .5)
        s, c = math.sin(latitude), math.cos(latitude)
        points.append([
            add(center, rotate(orientation, (math.sin(TAU * j / divisions) * c * radii[0],
                                            s * radii[1], math.cos(TAU * j / divisions) * c * radii[2])))
            for j in range(divisions)
        ])
    rings(mat, points, divisions, weights)


def sweep(mat, controls, weights, divisions=10, steps=4, reference=(0, 0, 1)):
    span = len(controls) - 1
    points = []
    for i in range(span * steps + 1):
        t = i / steps
        x, y, z, width, height = sample(controls, t)
        tangent = unit(sub(sample(controls, min(span, t + .02))[:3],
                           sample(controls, max(0, t - .02))[:3]))
        v = unit(sub(reference, scale(tangent, dot(reference, tangent))))
        if length(v) == 0:
            v = unit(cross(tangent, (1, 0, 0)))
        u = cross(v, tangent)
        points.append([
            add((x, y, z), add(scale(u, math.cos(TAU * j / divisions) * max(.00025, width)),
                                scale(v, math.sin(TAU * j / divisions) * max(.00025, height))))
            for j in range(divisions)
        ])
    rings(mat, points, divisions, weights)


def cord(mat, points, weight, radius=.003, steps=3):
    sweep(mat, [(*p, radius, radius) for p in points], weight, 6, steps=steps)


FACE_ROWS = [
    (1.135, 0, .043, .003, .006), (1.145, 0, .025, .084, .075),
    (1.168, 0, .013, .141, .129), (1.209, 0, .005, .190, .164),
    (1.265, 0, -.002, .222, .190), (1.329, 0, -.009, .233, .203),
    (1.398, 0, -.011, .234, .202), (1.454, 0, -.013, .216, .196),
    (1.505, 0, -.017, .177, .170), (1.537, 0, -.012, .104, .109),
    (1.548, 0, -.009, .002, .002),
]


def face_z(x, y):
    for i in range(len(FACE_ROWS) - 1):
        if FACE_ROWS[i + 1][0] >= y:
            lo, hi = 0, 1
            for _ in range(10):
                middle = (lo + hi) / 2
                if sample(FACE_ROWS, i + middle)[0] < y:
                    lo = middle
                else:
                    hi = middle
            _, _, z, width, depth = sample(FACE_ROWS, i + (lo + hi) / 2)
            return z + depth * math.sqrt(max(0, 1 - (x / width) ** 2))
    return 0


def eye_point(x, y, raise_by):
    return x, y, face_z(x, y) + raise_by


def lens(mat, cx, cy, rx, ry, weights, off=.005, doming=.012, almond=False, tilt=0):
    divisions, row_count = (24, 4) if rx > .03 else (16, 3)
    off *= .74
    doming *= .74
    vertices = [eye_point(cx, cy, off + doming)]
    triangles = []
    for row in range(1, row_count + 1):
        t = row / row_count
        for j in range(divisions):
            a = TAU * j / divisions
            dx = math.cos(a) * rx * t
            dy = math.sin(a) * ry * t
            if almond:
                dy *= 1 - .68 * abs(math.cos(a)) ** 2
            vertices.append(eye_point(cx + dx, cy + dy + tilt * dx, off + doming * (1 - t * t)))
    for j in range(divisions):
        triangles.append((0, 1 + j, 1 + (j + 1) % divisions))
    for row in range(1, row_count):
        for j in range(divisions):
            a, b = 1 + (row - 1) * divisions + j, 1 + (row - 1) * divisions + (j + 1) % divisions
            triangles.extend(((a, a + divisions, b + divisions), (a, b + divisions, b)))
    mesh(mat, vertices, triangles, weights)


def head_geometry():
    head = rigid('head')
    profile(SKIN, FACE_ROWS, head, 36, 4)
    profile(SKIN, [(1.024, 0, 0, .058, .059), (1.086, 0, -.002, .066, .066),
                   (1.157, 0, -.007, .074, .075)], blend('neck', 'head', 1, 1.09, 1.15))
    # Integrate the temples and small sculpted ears with the face oval.
    for sign in (-1, 1):
        surface(SKIN, (sign * .219, 1.278, -.006), (.055, .075, .052), head, orientation=roll(sign * -.24))
        surface(SKIN_SHADE, (sign * .24, 1.279, .037), (.029, .045, .013), head)
        surface(SKIN, (sign * .228, 1.263, .043), (.020, .023, .011), head)
    surface(SKIN, (0, 1.263, .183), (.035, .034, .025), head)
    surface(SKIN, (0, 1.251, .202), (.023, .015, .019), head)
    for sign in (-1, 1):
        cx, cy = sign * .095, 1.319
        lens(DARK, cx, cy + .003, .068, .045, head, doming=.014, almond=True, tilt=sign * .10)
        lens(WHITE, cx, cy - .003, .063, .039, head, off=.009, doming=.014, almond=True, tilt=sign * .10)
        lens(DARK, cx, cy - .001, .032, .036, head, off=.024, doming=.005)
        lens(IRIS, cx, cy - .003, .029, .034, head, off=.027, doming=.004)
        lens(IRIS_LIGHT, cx, cy - .013, .023, .019, head, off=.030, doming=.004)
        lens(DARK, cx, cy + .001, .015, .023, head, off=.035, doming=.004)
        lens(WHITE, cx - .010, cy + .013, .009, .009, head, off=.043, doming=.001)
        lens(WHITE, cx + .010, cy - .009, .004, .004, head, off=.042, doming=.001)
        brows = [
            (*eye_point(sign * .041, 1.377, .009), .003, .003),
            (*eye_point(sign * .076, 1.387, .010), .010, .007),
            (*eye_point(sign * .117, 1.388, .010), .009, .008),
            (*eye_point(sign * .157, 1.377, .007), .002, .002),
        ]
        sweep(HAIR, brows, head)
    mouth = [eye_point(-.029, 1.204, .003), eye_point(-.011, 1.207, .004),
             eye_point(.006, 1.208, .005), eye_point(.028, 1.204, .003)]
    cord(SKIN_SHADE, mouth, head, .0029)

    # Sculpt the crown and irregular hairline as an ellipsoidal scalp surface.
    scalp = []
    for i in range(14):
        row = []
        for j in range(60):
            angle = TAU * j / 60
            front = math.cos(angle)
            part = .09 * math.sin(angle * 2 + .5) * max(0, front)
            low = -.56 + 1.08 * ease((front + .09) / 1.09) + part + .055 * math.cos(angle * 9)
            t = i / 13
            phi = (1 - t) * low + t * 1.565
            radius = math.cos(phi)
            row.append((.258 * math.sin(angle) * radius, 1.343 + .249 * math.sin(phi),
                        -.030 + (.239 + .032 * max(0, front)) * front * radius))
        scalp.append(row)
    rings(HAIR, scalp, 60, head, caps=False)

    def lock(mat, coords, ridge=True):
        sweep(mat, coords, head, 12, 4)
        if ridge:
            cord(HAIR_SEAM, [(x - .012, y + .004, z + .82 * h) for x, y, z, _w, h in coords], head, .0022)

    # Side-parted bundles sweep toward the temples and overlap the back layers.
    lock(HAIR_DARK, [( .076, 1.559, .077, .022, .016), (.008, 1.596, .123, .057, .038),
                     (-.108, 1.557, .175, .072, .042), (-.179, 1.448, .158, .064, .038),
                     (-.239, 1.326, .080, .033, .022), (-.251, 1.298, .087, .002, .002)])
    lock(HAIR_LIGHT, [(.072, 1.537, .143, .014, .013), (.005, 1.564, .176, .044, .038),
                      (-.077, 1.526, .203, .056, .037), (-.123, 1.460, .189, .057, .033),
                      (-.184, 1.401, .164, .042, .026), (-.231, 1.381, .113, .003, .003)])
    lock(HAIR_DARK, [(.063, 1.540, .165, .015, .011), (.034, 1.522, .192, .039, .029),
                     (-.013, 1.493, .209, .043, .028), (-.046, 1.445, .203, .030, .018),
                     (-.039, 1.409, .193, .001, .002)])
    lock(HAIR_LIGHT, [(.086, 1.565, .095, .017, .022), (.141, 1.540, .129, .047, .035),
                      (.189, 1.462, .148, .052, .036), (.217, 1.395, .125, .041, .032),
                      (.255, 1.356, .077, .027, .021), (.282, 1.361, .067, .002, .002)])
    lock(HAIR_DARK, [(.099, 1.578, .043, .020, .016), (.185, 1.556, .019, .057, .049),
                     (.247, 1.461, .008, .060, .040), (.254, 1.383, -.009, .043, .037),
                     (.237, 1.301, .011, .003, .004)], False)
    lock(HAIR_LIGHT, [(-.027, 1.593, .009, .014, .016), (-.109, 1.571, -.021, .053, .036),
                      (-.203, 1.502, -.002, .061, .045), (-.258, 1.427, .028, .048, .038),
                      (-.266, 1.387, .062, .024, .027), (-.297, 1.400, .051, .002, .002)], False)
    for row, base_height in enumerate((1.444, 1.348)):
        for index in range(7):
            a = -1.38 + index * .44 + .13 * row
            y = base_height + .022 * math.sin(index * 1.51 + row * 1.04)
            width = .96 + .14 * math.sin(index * 1.67 - row * 1.42)
            side = math.sin(a)
            back = -math.cos(a)
            radial = (side, 0, back)
            x, z = side * .220, -.032 + back * .202
            controls = [
                (x * .58, y + .119, -.035 + back * .135, .015, .010),
                (x * .89 - .024, y + .062, z + .018 * back, .044 * width, .033),
                (x * 1.04 - .005, y + .020, z + .027 * back, .051 * width, .030),
                (x * .97 + .019, y - .043, z + .014 * back, .035 * width, .024),
                (x * .87 + .044, y - .099, z - .012 * back, .002, .002),
            ]
            sweep(HAIR_LIGHT if (index + row) % 3 == 0 else HAIR_DARK, controls, head, 9, 4, radial)
    for i in range(5):
        x = (i - 2) * .052
        lock(HAIR_DARK, [(x - .025, 1.302, -.237 + abs(x) * .32, .039, .024),
                         (x - .015, 1.248, -.207 + abs(x) * .23, .036, .025),
                         (x + .018, 1.188 + abs(x) * .23, -.178, .002, .003)], False)


def clothing_geometry():
    jacket = blend('hips', 'spine', 1, .73, .93)
    profile(GOLD, [(.690, 0, .003, .149, .087), (.723, 0, .009, .181, .109),
                   (.832, 0, .011, .163, .126), (.966, 0, .005, .175, .115),
                   (1.055, 0, .006, .113, .087), (1.082, 0, 0, .065, .064)], jacket)
    profile(DENIM, [(.668, 0, 0, .172, .110), (.694, 0, .001, .198, .118),
                    (.757, 0, .002, .207, .131), (.856, 0, .005, .189, .136),
                    (.965, 0, .006, .196, .125), (1.026, 0, .002, .181, .109),
                    (1.068, 0, -.001, .100, .076)], jacket, 32, 4, .27)
    profile(DENIM_LIGHT, [(.671, 0, .001, .187, .112), (.679, 0, .003, .199, .120),
                          (.710, 0, .001, .204, .125), (.719, 0, 0, .195, .122)], jacket, 32, 3, .29)
    profile(THREAD, [(1.037, 0, .008, .074, .061), (1.051, 0, .008, .078, .066),
                     (1.062, 0, .005, .073, .066)], jacket)
    profile(GOLD, [(.880, 0, -.137, .026, .016), (.923, 0, -.144, .099, .031),
                   (.987, 0, -.141, .148, .049), (1.066, 0, -.104, .157, .083),
                   (1.107, 0, -.052, .145, .061), (1.113, 0, -.034, .118, .034)], jacket)
    collar = [( .108 * math.sin(a), 1.085 - .041 * math.cos(a), .015 + .088 * math.cos(a),
                .019, .030) for a in [TAU * i / 16 for i in range(17)]]
    sweep(GOLD_DARK, collar, jacket, 9, 2, (0, 1, 0))
    sweep(GOLD, [(x, y + .007, z, .022, .036) for x, y, z, _w, _h in collar], jacket, 10, 2, (0, 1, 0))
    cord(GOLD_DARK, [(-.134, 1.064, -.129), (-.094, 1.013, -.179), (0, .971, -.194),
                      (.094, 1.013, -.179), (.134, 1.064, -.129)], jacket, .004)
    for sign in (-1, 1):
        # Lapel seam, fitted pockets and topstitched denim tabs.
        cord(DENIM_EDGE, [(sign * .038, 1.041, .099), (sign * .054, .968, .130),
                          (sign * .052, .836, .139), (sign * .056, .699, .127)], jacket, .005)
        pocket = [(sign * .082, .953, .119), (sign * .147, .953, .100),
                  (sign * .154, .904, .092), (sign * .113, .882, .115),
                  (sign * .076, .900, .130), (sign * .082, .953, .119)]
        cord(DENIM_EDGE, pocket, jacket, .0034)
        sweep(DENIM_LIGHT, [(*p, .009, .005) for p in ((sign * .076, .951, .124),
                            (sign * .116, .944, .118), (sign * .150, .946, .102))], jacket)
        surface(BUTTON, (sign * .115, .937, .122), (.007, .007, .004), jacket, 10, 6)
        cord(DENIM_EDGE, [(sign * .143, .826, .102), (sign * .124, .806, .111),
                          (sign * .110, .785, .120)], jacket, .004)
        if sign == -1:
            for y, z in [(.907, .140), (.840, .147), (.778, .146), (.713, .135)]:
                surface(BUTTON, (sign * .058, y, z), (.005, .005, .003), jacket, 10, 6)
        drop = .022 if sign == 1 else 0
        sweep(GOLD, [(sign * .061, 1.050, .096, .013, .011),
                     (sign * .035, .984, .144, .012, .009),
                     (sign * .038, .870, .151, .017, .008),
                     (sign * .034, .763 - drop, .143, .016, .008)], jacket, 10, 5)
        sweep(GOLD_DARK, [(sign * .035, .781 - drop, .144, .016, .008),
                          (sign * .033, .761 - drop, .144, .017, .009)], jacket)

    profile(JEANS, [(.598, 0, -.012, .124, .093), (.626, 0, -.014, .170, .106),
                    (.700, 0, -.014, .184, .125), (.738, 0, -.013, .187, .112),
                    (.784, 0, -.007, .176, .105), (.797, 0, -.002, .150, .090)], rigid('hips'))
    for sign, side in [(-1, 'R'), (1, 'L')]:
        arm = lambda p: sleeve_weights(side, p)
        legs = lambda p: trousers_weights(side, p)
        hand, foot = rigid('hand.' + side), rigid('foot.' + side)
        profile(DENIM, [(.683, sign * .244, .029, .047, .048), (.710, sign * .245, .030, .065, .060),
                        (.751, sign * .247, .025, .070, .067), (.781, sign * .239, .010, .063, .063),
                        (.828, sign * .230, .012, .071, .075), (.880, sign * .217, .006, .079, .078),
                        (.950, sign * .197, -.001, .075, .073), (1.008, sign * .177, -.001, .065, .069),
                        (1.044, sign * .171, 0, .020, .026)], arm, 22)
        profile(DENIM_LIGHT, [(.689, sign * .245, .029, .046, .048), (.695, sign * .245, .028, .055, .058),
                              (.724, sign * .245, .027, .059, .060), (.731, sign * .245, .028, .054, .056)], arm, 18)
        cord(DENIM_EDGE, [(sign * .254, .981, .032), (sign * .281, .913, .034), (sign * .295, .829, .044),
                          (sign * .302, .769, .050), (sign * .290, .728, .061)], arm, .003)
        surface(SKIN, (sign * .247, .653, .036), (.048, .057, .031), hand, orientation=roll(-sign * .13))
        surface(SKIN, (sign * .221, .654, .065), (.020, .033, .018), hand, orientation=roll(sign * .42))
        for i in range(3):
            surface(SKIN, (sign * (.225 + i * .016), .618 + (i - 1) ** 2 * .005, .038),
                    (.013, .026, .024), hand, 12, 8, orientation=pitch(.18))

        profile(JEANS, [(.116, sign * .114, .005, .072, .066), (.151, sign * .115, .012, .090, .085),
                        (.192, sign * .118, .002, .098, .087), (.230, sign * .113, .024, .089, .081),
                        (.298, sign * .112, .005, .085, .078), (.402, sign * .112, .014, .088, .083),
                        (.492, sign * .109, .024, .095, .090), (.574, sign * .105, .002, .093, .094),
                        (.671, sign * .093, -.003, .095, .099), (.753, sign * .090, -.019, .085, .104)], legs, 30, 4)
        profile(DENIM_LIGHT, [(.115, sign * .114, .007, .066, .061), (.123, sign * .114, .008, .077, .075),
                              (.151, sign * .114, .011, .084, .079), (.158, sign * .114, .011, .079, .074)], legs, 24)
        cord(DENIM_EDGE, [(sign * .178, .743, .012), (sign * .201, .662, .012), (sign * .200, .555, .023),
                          (sign * .204, .483, .046), (sign * .198, .397, .036), (sign * .196, .285, .019),
                          (sign * .210, .190, .022), (sign * .190, .140, .028)], legs, .0034)
        cord(THREAD, [(sign * .082, .734, .095), (sign * .123, .717, .101),
                      (sign * .157, .690, .081), (sign * .178, .672, .048)], legs, .0025)
        cord(DENIM_EDGE, [(sign * .033, .731, -.110), (sign * .139, .737, -.107), (sign * .152, .675, -.112),
                          (sign * .089, .645, -.116), (sign * .035, .668, -.121), (sign * .033, .731, -.110)], legs, .0033)
        y = .49 if sign == 1 else .514
        center = (sign * .106, y, .111 if sign == 1 else .106)
        rx, ry = (.054, .029) if sign == 1 else (.045, .026)
        border = []
        for j in range(25):
            a = TAU * j / 24
            d = 1 + .13 * math.cos(a * 7) + .07 * math.sin(a * 11)
            dx, dy = math.cos(a) * rx * d, math.sin(a) * ry * d
            border.append(add(center, (dx, dy, .008 - .80 * abs(dx) ** 1.2)))
        mesh(SKIN, [add(center, (0, 0, .011))] + border[:-1],
             [(0, 1 + j, 1 + (j + 1) % 24) for j in range(24)], legs)
        cord(DENIM_LIGHT, border, legs, .0036, 1)
        for j in range(3):
            d = (j - 1) * .013
            cord(THREAD, [add(center, (-rx * .87, d - .002, -.001)), add(center, (-.007, d + .004, .013)),
                          add(center, (rx * .85, d + .003, -.001))], legs, .00145, 3)
        for j in range(4):
            x, dy, z = border[(j * 6 + 2) % 24]
            cord(THREAD, [(x, dy, z + .001), (x - .003, dy - .006, z + .001),
                          (x + .004, dy - .010, z + .001)], legs, .00125, 2)

        x = sign * .114
        profile(SOLE, [(0, x, .040, .080, .124), (.007, x, .040, .090, .132),
                       (.023, x, .048, .090, .139), (.033, x, .048, .085, .135)], foot, 28, 3, squareness=.70)
        profile(SHOE, [(.023, x, .049, .085, .137), (.031, x, .050, .089, .137),
                       (.050, x, .049, .086, .131), (.067, x, .040, .082, .119),
                       (.087, x, .012, .074, .097), (.107, x, -.006, .069, .078),
                       (.136, x, -.010, .064, .063), (.146, x, -.011, .058, .061)], foot, 32, 3, squareness=.72)
        cord(THREAD, [(x - .064, .060, .124), (x - .035, .069, .146), (x, .073, .145),
                      (x + .036, .069, .144), (x + .064, .060, .124)], foot, .003)
        for j in range(4):
            z = .043 + j * .020
            y = .127 - j * .014
            surface(THREAD, (x - .031, y - .004, z), (.006, .003, .006), foot, 10, 5)
            surface(THREAD, (x + .030, y - .004, z), (.006, .003, .006), foot, 10, 5)
            cord(WHITE, [(x - .032, y, z + .003), (x, y + .006, z - .003),
                         (x + .031, y, z + .003)], foot, .0041)
        cord(WHITE, [(x - .022, .126, .049), (x - .038, .139, .030), (x - .016, .141, .023),
                     (x + .021, .128, .051), (x + .038, .138, .035), (x + .018, .141, .025),
                     (x - .005, .129, .042)], foot, .003)


NEUTRAL_HIP = (0, .731, 0)
FOOT_SIGNS = (-1, 1)
BASE_FEET = tuple((s * .122, .116, .01) for s in FOOT_SIGNS)


def link_pose(start, target, pole, rest_upper, rest_lower, frame):
    """Solve the two-link chain and return joint plus segment rotations."""
    target_dir = sub(target, start)
    first, second = length(rest_upper), length(rest_lower)
    d = clamp(length(target_dir), abs(first - second) + .001, first + second - .0002)
    straight = unit(target_dir)
    orthogonal = unit(sub(pole, scale(straight, dot(pole, straight))))
    if length(orthogonal) < .0001:
        orthogonal = unit(cross(straight, (1, 0, 0)))
    projected = (first * first + d * d - second * second) / (2 * d)
    bent = math.sqrt(max(0, first * first - projected * projected))
    joint = add(start, add(scale(straight, projected), scale(orthogonal, bent)))
    end = add(start, scale(straight, d))

    def twist(rest, current):
        return combine(frame, point_toward(rest, rotate(inverse(frame), current)))

    return joint, end, twist(rest_upper, sub(joint, start)), twist(rest_lower, sub(end, joint))


def figure(hip, facing=0, body_pitch=0, chest_pitch=0, head_tilt=0, feet=BASE_FEET,
           toe=(0, 0), feet_facing=None, wrists=((0, 0, 0), (0, 0, 0)), head_turn=0, bank=0):
    root_frame = yaw(facing)
    pelvis = combine(root_frame, pitch(body_pitch))
    chest = combine(pelvis, combine(pitch(chest_pitch), roll(bank)))
    neck_frame = combine(chest, pitch(head_tilt))
    head_frame = combine(neck_frame, yaw(head_turn))
    spine = add(hip, rotate(pelvis, sub(at('spine'), at('hips'))))
    neck = add(spine, rotate(chest, sub(at('neck'), at('spine'))))
    head = add(neck, rotate(neck_frame, sub(at('head'), at('neck'))))
    world = {'root': (ZERO, IDENTITY), 'hips': (hip, pelvis), 'spine': (spine, chest),
             'neck': (neck, neck_frame), 'head': (head, head_frame)}
    for i, side in enumerate(('R', 'L')):
        thigh, shin, foot = (part + '.' + side for part in ('thigh', 'shin', 'foot'))
        shoulder, elbow, hand = (part + '.' + side for part in ('shoulder', 'elbow', 'hand'))
        leg_root = add(hip, rotate(pelvis, sub(at(thigh), at('hips'))))
        joint, end, thigh_q, shin_q = link_pose(leg_root, feet[i], rotate(pelvis, (0, 0, 1)),
                                               sub(at(shin), at(thigh)), sub(at(foot), at(shin)), pelvis)
        foot_frame = combine(yaw(facing if feet_facing is None else feet_facing), pitch(toe[i]))
        world.update({thigh: (leg_root, thigh_q), shin: (joint, shin_q), foot: (end, foot_frame)})
        arm_root = add(spine, rotate(chest, sub(at(shoulder), at('spine'))))
        goal = add(spine, rotate(chest, add(sub(at(hand), at('spine')), wrists[i])))
        pole = rotate(chest, (FOOT_SIGNS[i] * .36, 0, -1))
        joint, end, shoulder_q, elbow_q = link_pose(arm_root, goal, pole,
                                                    sub(at(elbow), at(shoulder)), sub(at(hand), at(elbow)), chest)
        palm_q = turns(elbow_q, chest, .28)
        world.update({shoulder: (arm_root, shoulder_q), elbow: (joint, elbow_q), hand: (end, palm_q)})
    local = {}
    for name, (parent, _rest) in BONES.items():
        p, q = world[name]
        if parent:
            base, rotation = world[parent]
            inv = inverse(rotation)
            local[name] = (rotate(inv, sub(p, base)), unit(combine(inv, q)))
        else:
            local[name] = (p, q)
    return local


def idle(t):
    breath = math.sin(TAU * t) * .008
    lift = (1 - math.cos(TAU * t)) * .002
    return figure(add(NEUTRAL_HIP, (0, lift, 0)), chest_pitch=breath, head_tilt=-breath * .6,
                  wrists=((-.001, 0, breath), (.001, 0, breath)), head_turn=-breath)


WALK_PERIOD = .84
WALK_SPEED = .95


def walk(t):
    feet, toe = [], []
    stance = .54
    half_travel = WALK_SPEED * WALK_PERIOD * stance / 2
    for i, side in enumerate(FOOT_SIGNS):
        p = (t + i * .5) % 1
        if p < stance:
            step = p / stance
            forward = half_travel * (1 - 2 * step)
            lift = .0
            heel_toe = .17 * (max(0, step - .81) / .19) ** 2 - .09 * (max(0, .15 - step) / .15) ** 2
            lift += max(0, heel_toe * .168, -heel_toe * .074)
        else:
            step = (p - stance) / (1 - stance)
            forward = half_travel * (2 * ease(step) - 1)
            lift = math.sin(math.pi * step) ** 1.3 * .078
            heel_toe = .17 * (1 - step) - .09 * step
            lift += max(0, heel_toe * .168, -heel_toe * .074)
        feet.append((side * .119, .116 + lift, .052 + forward))
        toe.append(heel_toe)
    swing = math.cos(TAU * t)
    hips = (.015 * math.sin(t * TAU), .705 + .014 * math.cos(2 * TAU * (t - .27)), .009)
    return figure(hips, chest_pitch=.075, head_tilt=-.048, feet=feet, toe=toe,
                  wrists=((.006, .042, -.109 * swing), (-.006, .042, .109 * swing)),
                  head_turn=swing * .027, bank=-swing * .037)


def state(hip, feet=BASE_FEET, facing=0, body_pitch=0, chest_pitch=0, head_tilt=0,
          toe=(0, 0), feet_facing=None, wrists=((0, 0, 0), (0, 0, 0))):
    return (hip, facing, body_pitch, chest_pitch, head_tilt, feet[0], feet[1], toe[0], toe[1],
            facing if feet_facing is None else feet_facing, wrists[0], wrists[1])


def from_state(values):
    hip, facing, tilt, chest, head, a, b, x, y, foot_heading, left, right = values
    return figure(hip, facing, tilt, chest, head, (a, b), (x, y), foot_heading, (left, right))


def timeline(keys, t):
    for (a, start), (b, target) in zip(keys, keys[1:]):
        if t <= b:
            p = ease((t - a) / (b - a))
            return tuple(mix(x, y, p) if isinstance(x, tuple) else x + (y - x) * p
                         for x, y in zip(start, target))
    return keys[-1][1]


NEUTRAL_STATE = state(NEUTRAL_HIP)
SIT_FEET = ((-.130, .141, -.331), (.132, .141, -.305))
SIT_HANDS = ((.043, .085, .141), (-.041, .079, .151))
SIT_STATE = state((0, .665, -.540), SIT_FEET, body_pitch=-.050, chest_pitch=.057,
                  head_tilt=.011, wrists=SIT_HANDS)
SIT_KEYS = [
    (0, NEUTRAL_STATE),
    (.19, state((.031, .716, -.079), ((-.124, .163, -.128), BASE_FEET[1]),
                chest_pitch=.060, wrists=((.002, .015, .008), (-.003, .019, -.016)))),
    (.35, state((-.031, .705, -.205), ((-.128, .141, -.279), (.126, .170, -.133)),
                chest_pitch=.137, wrists=((.007, .035, .030), (-.004, .021, -.023)))),
    (.52, state((-.013, .699, -.307), (SIT_FEET[0], (.131, .158, -.264)), chest_pitch=.225,
                head_tilt=-.113, toe=(0, -.07), wrists=((.011, .058, .087), (-.014, .051, .081)))),
    (.76, state((0, .685, -.482), SIT_FEET, chest_pitch=.193, head_tilt=-.098,
                wrists=((.037, .085, .130), (-.033, .083, .122)))),
    (1, SIT_STATE),
]


def sit_idle(t):
    values = list(SIT_STATE)
    breath = math.sin(t * TAU) * .009
    values[3] += breath
    values[4] -= breath * .6
    return from_state(values)


# Bed contact stage is baked inside the skeleton. The outer scene node stays at
# the approach point, relative to the floor used to measure the sleep surface.
LYING_FEET = ((.603, .714, .955), (.601, .712, .725))
LIE_STATE = state((0, .733, .840), LYING_FEET, math.pi / 2,
                  body_pitch=-1.51, chest_pitch=.218, head_tilt=-.041,
                  toe=(-.33, -.30), wrists=((-.014, .041, .032), (.018, .066, .090)))
BED_KEYS = [
    (0, NEUTRAL_STATE),
    (.11, state((-.027, .714, .090), ((-.154, .145, .164), (.105, .174, .083)), facing=.46,
                feet_facing=.44, chest_pitch=.048, wrists=((.008, .027, -.021), (.002, .019, .052)))),
    (.22, state((-.024, .712, .203), ((-.147, .164, .194), (.125, .140, .198)), facing=1.65,
                feet_facing=1.57, chest_pitch=.072, wrists=((.001, .072, .039), (-.005, .079, .033)))),
    (.34, state((.026, .716, .347), ((.144, .149, .236), (-.110, .147, .219)), facing=math.pi,
                chest_pitch=.126, head_tilt=-.037, toe=(.04, .034),
                wrists=((-.014, .031, -.048), (.019, .029, -.056)))),
    (.47, state((.039, .711, .478), ((.162, .211, .225), (-.113, .208, .222)), facing=math.pi,
                chest_pitch=.156, head_tilt=-.068, toe=(.46, .45),
                wrists=((-.014, .042, -.061), (.020, .037, -.067)))),
    (.58, state((.034, .743, .582), ((.264, .477, .228), (.001, .399, .246)), facing=2.90,
                body_pitch=-.30, chest_pitch=.056, head_tilt=.17, feet_facing=2.96,
                toe=(-.09, -.07), wrists=((-.041, .023, -.095), (.003, .056, -.054)))),
    (.69, state((.041, .753, .654), ((.448, .729, .336), (.236, .720, .313)), facing=2.55,
                body_pitch=-.72, chest_pitch=.182, head_tilt=.18, feet_facing=2.49,
                toe=(-.29, -.27), wrists=((-.037, .045, -.073), (.024, .081, -.010)))),
    (.80, state((.031, .753, .812), ((.476, .754, .878), (.361, .728, .664)), facing=1.87,
                body_pitch=-1.16, chest_pitch=.226, head_tilt=.17, feet_facing=1.85,
                toe=(-.33, -.26), wrists=((-.031, .043, -.046), (.022, .079, .018)))),
    (.89, state((.006, .749, .841), ((.571, .715, .961), (.533, .708, .718)), facing=1.62,
                body_pitch=-1.43, chest_pitch=.227, head_tilt=-.019, feet_facing=1.65,
                toe=(-.35, -.25), wrists=((-.018, .034, .008), (.018, .060, .068)))),
    (1, LIE_STATE),
]


def lie_idle(t):
    values = list(LIE_STATE)
    breath = (1 - math.cos(t * TAU)) * .007
    values[3] += breath
    values[4] -= breath * .58
    return from_state(values)


CLIPS = [
    ('idle', 2.8, idle),
    ('walk', WALK_PERIOD, walk),
    ('sit_down', 1.64, lambda t: from_state(timeline(SIT_KEYS, t))),
    ('sit_idle', 3.2, sit_idle),
    ('stand_up', 1.49, lambda t: from_state(timeline(SIT_KEYS, 1 - t))),
    ('lie_down', 2.85, lambda t: from_state(timeline(BED_KEYS, t))),
    ('lie_idle', 3.6, lie_idle),
    ('get_up', 2.55, lambda t: from_state(timeline(BED_KEYS, 1 - t))),
]


class Gltf:
    def __init__(self):
        self.data = bytearray()
        self.views = []
        self.accessors = []

    def accessor(self, values, packing, kind, target=None, bounds=False):
        components = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[kind]
        start = len(self.data)
        self.data.extend(b''.join(struct.pack('<' + packing * components, *item) for item in values))
        view = {'buffer': 0, 'byteOffset': start, 'byteLength': len(self.data) - start}
        if target:
            view['target'] = target
        self.data.extend(b'\0' * (-len(self.data) % 4))
        acc = {'bufferView': len(self.views), 'componentType': {'f': 5126, 'B': 5121, 'H': 5123}[packing],
               'count': len(values), 'type': kind}
        if bounds:
            acc.update(min=list(map(min, zip(*values))), max=list(map(max, zip(*values))))
        self.views.append(view)
        self.accessors.append(acc)
        return len(self.accessors) - 1

    def write(self, path, content):
        document = {'asset': {'version': '2.0', 'generator': '小屋角色制作脚本'},
                    'buffers': [{'byteLength': len(self.data)}], 'bufferViews': self.views,
                    'accessors': self.accessors, **content}
        encoded = json.dumps(document, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
        encoded += b' ' * (-len(encoded) % 4)
        total = 28 + len(encoded) + len(self.data)
        with path.open('wb') as f:
            f.write(struct.pack('<4sIII4s', b'glTF', 2, total, len(encoded), b'JSON'))
            f.write(encoded)
            f.write(struct.pack('<I4s', len(self.data), b'BIN\0'))
            f.write(self.data)


def export(path, clips):
    gltf = Gltf()
    primitives = []
    for mat, (p, n, i, j, w) in sorted(PARTS.items()):
        attrs = {'POSITION': gltf.accessor(p, 'f', 'VEC3', 34962, bounds=True),
                 'NORMAL': gltf.accessor(n, 'f', 'VEC3', 34962),
                 'JOINTS_0': gltf.accessor(j, 'B', 'VEC4', 34962),
                 'WEIGHTS_0': gltf.accessor(w, 'f', 'VEC4', 34962)}
        primitives.append({'attributes': attrs, 'indices': gltf.accessor([(v,) for v in i], 'H', 'SCALAR', 34963),
                           'material': mat})
    nodes = []
    matrices = []
    for name, (parent, pos) in BONES.items():
        nodes.append({'name': name, 'translation': sub(pos, at(parent)) if parent else pos})
        if parent:
            nodes[BONE_INDEX[parent]].setdefault('children', []).append(BONE_INDEX[name])
        x, y, z = pos
        matrices.append((1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1))
    mesh_index = len(nodes)
    nodes.append({'name': '角色蒙皮', 'mesh': 0, 'skin': 0})
    skin = {'joints': list(BONE_INDEX.values()), 'skeleton': 0,
            'inverseBindMatrices': gltf.accessor(matrices, 'f', 'MAT4')}
    animations = []
    for name, duration, motion in clips:
        frame_count = math.ceil(duration * 24)
        time = gltf.accessor([(duration * i / frame_count,) for i in range(frame_count + 1)],
                             'f', 'SCALAR', bounds=True)
        poses = [motion(i / frame_count) for i in range(frame_count + 1)]
        samplers, channels = [], []
        for joint, index in BONE_INDEX.items():
            if joint == 'root':
                continue
            positions = [pose[joint][0] for pose in poses]
            rotations = []
            for pose in poses:
                q = pose[joint][1]
                rotations.append(scale(q, -1) if rotations and dot(rotations[-1], q) < 0 else q)
            for prop, values, kind in [('translation', positions, 'VEC3'), ('rotation', rotations, 'VEC4')]:
                channel = {'sampler': len(samplers), 'target': {'node': index, 'path': prop}}
                channels.append(channel)
                samplers.append({'input': time, 'interpolation': 'LINEAR',
                                 'output': gltf.accessor(values, 'f', kind)})
        animations.append({'name': name, 'samplers': samplers, 'channels': channels})
    gltf.write(path, {'scene': 0, 'scenes': [{'nodes': [0, mesh_index]}], 'nodes': nodes,
                      'skins': [skin], 'meshes': [{'name': '角色', 'primitives': primitives}],
                      'materials': MATERIALS, 'animations': animations})
    triangles = sum(len(part[2]) // 3 for part in PARTS.values())
    print(f'{path} ({path.stat().st_size:,} bytes, {triangles:,} triangles, '
          f'{len(MATERIALS)} materials, {len(BONES)} joints)')
    print(', '.join(f'{name} {duration:.2f}s' for name, duration, _ in clips))


def main():
    default = Path(__file__).resolve().parents[1] / 'public' / 'models' / 'character.glb'
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=default)
    options = parser.parse_args()
    head_geometry()
    clothing_geometry()
    export(options.output, CLIPS)


if __name__ == '__main__':
    main()
