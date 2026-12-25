/**
 * ppt-forge v0.5 Cinema-Grade 3D Pop-Up Book Engine (popup3d.js)
 * 零外部依赖、100% 离线 file:// 可运行，配合 three.min.js 使用。
 * 提供：
 *  1. 真实双拱 S 形曲面摊开精装古书（贴合顶面弧度的多层纸切口、圆弧书脊槽、烫金包角、垂坠丝绸书签带）
 *  2. 离线程序化 PMREM 环境反射贴图（让黄铜、鎏金、金属车漆、玻璃呈现真实暖金与星空高光，彻底告别死黑金属）
 *  3. 博物馆体积聚光灯锥（柔光光束倾泻在书页中央）
 *  4. 24×4 细分柔性弯曲 3D 翻页纸张 + 五次缓动交错展开控制器
 *  5. 通用 3D 粒子系统（刹车扬尘、火箭尾焰、地震冲击波环、漂浮金粉）
 */
(function (global) {
  'use strict';

  function smootherstep(x) {
    const t = Math.max(0, Math.min(1, x));
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  /**
   * 生成离线程序化 Equirectangular 环境贴图（暗夜博物馆暖光 / 暖日手账光 / 宋韵青绿光）
   * 通过 PMREMGenerator 注入 scene.environment，使高金属度 PBR 材质呈现逼真反射
   */
  function applyProceduralEnv(renderer, scene, preset) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const g = c.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 0, 256);

    if (preset === 'warm-paper') {
      bg.addColorStop(0, '#f3ead8');
      bg.addColorStop(0.45, '#e8dbc2');
      bg.addColorStop(0.55, '#b8a589');
      bg.addColorStop(1, '#6e5c45');
    } else if (preset === 'crimson-gold') {
      bg.addColorStop(0, '#2c1410');
      bg.addColorStop(0.42, '#5a2818');
      bg.addColorStop(0.58, '#2b120d');
      bg.addColorStop(1, '#120706');
    } else {
      // midnight-museum（默认：深靛蓝星夜 + 顶部暖金博物馆柔光箱）
      bg.addColorStop(0, '#14203d');
      bg.addColorStop(0.42, '#22365e');
      bg.addColorStop(0.56, '#1a2033');
      bg.addColorStop(1, '#090d18');
    }
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 256);

    // 柔和暖色主灯柔光箱（形成金属球与车漆上的电影级高光带）
    function addLightPatch(cx, cy, rx, ry, color) {
      const rg = g.createRadialGradient(cx, cy, 4, cx, cy, rx);
      rg.addColorStop(0, color);
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      g.save();
      g.translate(cx, cy);
      g.scale(1, ry / rx);
      g.fillStyle = rg;
      g.beginPath(); g.arc(0, 0, rx, 0, Math.PI * 2); g.fill();
      g.restore();
    }

    if (preset === 'warm-paper') {
      addLightPatch(140, 62, 110, 55, 'rgba(255,252,240,0.95)');
      addLightPatch(390, 88, 90, 48, 'rgba(245,232,205,0.75)');
    } else if (preset === 'crimson-gold') {
      addLightPatch(160, 72, 105, 58, 'rgba(255,212,130,0.95)');
      addLightPatch(380, 95, 85, 50, 'rgba(255,155,85,0.68)');
    } else {
      addLightPatch(165, 68, 115, 56, 'rgba(255,230,175,0.95)');
      addLightPatch(395, 86, 88, 46, 'rgba(120,185,245,0.65)');
      addLightPatch(260, 185, 130, 40, 'rgba(235,175,92,0.35)');
    }

    const eqTex = new THREE.CanvasTexture(c);
    eqTex.mapping = THREE.EquirectangularReflectionMapping;
    if (THREE.PMREMGenerator) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      scene.environment = pmrem.fromEquirectangular(eqTex).texture;
      eqTex.dispose();
      pmrem.dispose();
    } else {
      scene.environment = eqTex;
    }
  }

  /**
   * 书页高度函数：左右双页自然微拱、书脊自然下凹
   */
  function getPageArchY(x, halfW) {
    const nx = Math.min(1, Math.abs(x) / halfW);
    return 0.12 + Math.sin(nx * Math.PI) * 0.27 - (1 - nx) * 0.11;
  }

  /**
   * 创建带多层真实纸纹切口贴图的纹理
   */
  function makePageEdgeTexture(baseHex, lineRgba) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = baseHex || '#dcc9a6';
    g.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 3) {
      g.fillStyle = y % 6 === 0 ? (lineRgba || 'rgba(108,80,46,0.38)') : 'rgba(255,248,230,0.32)';
      g.fillRect(0, y, 128, 1.5);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(6, 2);
    return t;
  }

  /**
   * 创建真实双拱 S 形曲面精装立体书底座（零方块缝隙！）
   * 返回 { root, spreadMesh, turnLeaf, updateFlexibleLeaf }
   */
  function createSculptedBook(opts) {
    const o = Object.assign({
      width: 10.6,
      depth: 6.4,
      coverColor: 0x4a211d,
      ribbonColor: 0xb8352d,
      edgeColor: '#dbc8a4',
      leafColor: 0xe8d9bc,
      goldColor: 0xe2b65a,
      spreadTexture: null,
      pos: [0.3, -1.2, 0]
    }, opts || {});

    const halfW = o.width / 2;
    const halfD = o.depth / 2;
    const root = new THREE.Group();
    root.position.set(o.pos[0], o.pos[1], o.pos[2]);

    const leatherMat = new THREE.MeshStandardMaterial({ color: o.coverColor, roughness: 0.72, metalness: 0.16 });
    const goldMat = new THREE.MeshStandardMaterial({ color: o.goldColor, roughness: 0.24, metalness: 0.88 });
    const edgeMat = new THREE.MeshStandardMaterial({ map: makePageEdgeTexture(o.edgeColor), roughness: 0.88 });

    // 1. 贴合书脊弧度的硬壳精装封底（左板 + 中央弧形书脊托 + 右板）
    const boardL = new THREE.Mesh(new THREE.BoxGeometry(halfW + 0.24, 0.16, o.depth + 0.42), leatherMat);
    boardL.position.set(-halfW / 2 - 0.16, -0.32, 0); boardL.rotation.z = -0.02; boardL.receiveShadow = true;
    const boardR = new THREE.Mesh(new THREE.BoxGeometry(halfW + 0.24, 0.16, o.depth + 0.42), leatherMat);
    boardR.position.set(halfW / 2 + 0.16, -0.32, 0); boardR.rotation.z = 0.02; boardR.receiveShadow = true;
    const spineCradle = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, o.depth + 0.44, 18, 1, false, Math.PI, Math.PI), leatherMat);
    spineCradle.rotation.x = Math.PI / 2; spineCradle.position.set(0, -0.22, 0);
    root.add(boardL, boardR, spineCradle);

    // 四个精致黄铜烫金护角
    [[-halfW - 0.2, -halfD - 0.14], [halfW + 0.2, -halfD - 0.14], [-halfW - 0.2, halfD + 0.14], [halfW + 0.2, halfD + 0.14]].forEach(function (pt) {
      const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.34), goldMat);
      clasp.position.set(pt[0], -0.31, pt[1]);
      root.add(clasp);
    });

    // 2. 严格贴合顶面双拱曲率的真实书页厚块（ExtrudeGeometry，正面/背面严丝合缝！）
    const blockShape = new THREE.Shape();
    const steps = 48;
    blockShape.moveTo(-halfW, -0.22);
    for (let i = 0; i <= steps; i++) {
      const x = -halfW + (i / steps) * o.width;
      blockShape.lineTo(x, getPageArchY(x, halfW));
    }
    blockShape.lineTo(halfW, -0.22);
    blockShape.quadraticCurveTo(0, -0.3, -halfW, -0.22);
    blockShape.closePath();

    const blockGeo = new THREE.ExtrudeGeometry(blockShape, { depth: o.depth, bevelEnabled: false });
    blockGeo.translate(0, 0, -halfD);
    const pageBlock = new THREE.Mesh(blockGeo, edgeMat);
    pageBlock.receiveShadow = true;
    root.add(pageBlock);

    // 3. 顶面高精度曲面展开书页（微抬 0.012 盖在厚块正上方，杜绝 Z-fighting）
    const spGeo = new THREE.PlaneGeometry(o.width + 0.02, o.depth + 0.02, 56, 10);
    spGeo.rotateX(-Math.PI / 2);
    const spAttr = spGeo.attributes.position;
    for (let i = 0; i < spAttr.count; i++) {
      const x = spAttr.getX(i);
      spAttr.setY(i, getPageArchY(x, halfW) + 0.012);
    }
    spGeo.computeVertexNormals();
    const spreadMesh = new THREE.Mesh(
      spGeo,
      new THREE.MeshStandardMaterial({ map: o.spreadTexture, roughness: 0.86, metalness: 0.03 })
    );
    spreadMesh.receiveShadow = true;
    root.add(spreadMesh);

    // 4. 垂坠在书脊前缘的丝绸书签带（画龙点睛的精装书细节！）
    const ribCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.05, 0.2),
      new THREE.Vector3(0.06, 0.06, halfD - 0.1),
      new THREE.Vector3(0.14, -0.18, halfD + 0.25),
      new THREE.Vector3(0.24, -0.68, halfD + 0.55)
    ]);
    const ribbon = new THREE.Mesh(
      new THREE.TubeGeometry(ribCurve, 20, 0.055, 6, false),
      new THREE.MeshStandardMaterial({ color: o.ribbonColor, roughness: 0.55, metalness: 0.1 })
    );
    ribbon.scale.set(1.6, 0.32, 1);
    root.add(ribbon);

    // 5. 24×4 细分柔性弯曲翻页纸张
    const leafW = halfW - 0.04, leafD = o.depth - 0.06;
    const leafGeo = new THREE.PlaneGeometry(leafW, leafD, 24, 4);
    leafGeo.rotateX(-Math.PI / 2);
    leafGeo.translate(leafW / 2, 0, 0);
    const leafOrig = leafGeo.attributes.position.array.slice();
    const turnLeaf = new THREE.Mesh(
      leafGeo,
      new THREE.MeshStandardMaterial({ color: o.leafColor, roughness: 0.84, side: THREE.DoubleSide })
    );
    turnLeaf.position.set(0, 0.12, 0);
    turnLeaf.visible = false;
    root.add(turnLeaf);

    function updateFlexibleLeaf(progress, dir) {
      const p = dir > 0 ? progress : (1 - progress);
      const baseAngle = p * Math.PI;
      const curl = Math.sin(p * Math.PI) * 0.68;
      const pos = leafGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const ox = leafOrig[i * 3], oz = leafOrig[i * 3 + 2], u = ox / leafW;
        const a = baseAngle - curl * Math.sin(u * Math.PI * 0.85) * 0.46;
        pos.setXYZ(i, Math.cos(a) * ox, Math.sin(a) * ox + Math.sin(u * Math.PI) * curl * 0.48, oz);
      }
      pos.needsUpdate = true;
      leafGeo.computeVertexNormals();
    }

    return { root: root, spreadMesh: spreadMesh, turnLeaf: turnLeaf, updateFlexibleLeaf: updateFlexibleLeaf };
  }

  /**
   * 博物馆柔和体积聚光灯锥（透明渐变光束倾泻于立体书中央）
   */
  function createVolumetricBeam(colorHex, topY, height, radiusBottom, opacity) {
    const c = document.createElement('canvas'); c.width = 64; c.height = 256;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, 'rgba(255,255,255,0.45)');
    gr.addColorStop(0.55, 'rgba(255,255,255,0.14)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 256);
    const tex = new THREE.CanvasTexture(c);

    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, radiusBottom || 6.4, height || 9.8, 36, 1, true),
      new THREE.MeshBasicMaterial({
        color: colorHex || 0xffe4ad,
        alphaMap: tex,
        transparent: true,
        opacity: Math.min(opacity || 0.05, 0.055),
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    );
    mesh.position.set(0.3, (topY || 4.8) - (height || 9.5) / 2 + 1.2, 0);
    return mesh;
  }

  /**
   * 轻量 3D 实时烟雾 / 火花粒子发射器（刹车扬尘、火箭尾焰、碰撞烟雾）
   */
  function createParticleBurst(parent, count, colorHex, size) {
    const pool = [];
    const geo = new THREE.SphereGeometry(size || 0.09, 8, 8);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: colorHex || 0xe8e2d5, transparent: true, opacity: 0, depthWrite: false });
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      parent.add(m);
      pool.push({ mesh: m, life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0 });
    }
    let cursor = 0;
    return {
      emit: function (x, y, z, vx, vy, vz, maxLife) {
        const p = pool[cursor];
        cursor = (cursor + 1) % pool.length;
        p.mesh.position.set(x, y, z);
        p.mesh.scale.setScalar(0.5);
        p.mesh.visible = true;
        p.vx = vx; p.vy = vy; p.vz = vz;
        p.life = 0.001; p.maxLife = maxLife || 0.7;
      },
      update: function (dt) {
        for (let i = 0; i < pool.length; i++) {
          const p = pool[i];
          if (p.life <= 0) continue;
          p.life += dt;
          const u = p.life / p.maxLife;
          if (u >= 1) { p.life = 0; p.mesh.visible = false; continue; }
          p.mesh.position.x += p.vx * dt;
          p.mesh.position.y += p.vy * dt;
          p.mesh.position.z += p.vz * dt;
          const s = 0.6 + u * 1.6;
          p.mesh.scale.setScalar(s);
          p.mesh.material.opacity = (1 - u) * 0.55;
        }
      }
    };
  }

  /**
   * 载体 2：博物馆暗夜旋转聚光展台（Exploded Pedestal）
   * 适用于产品发布会、芯片/发动机、生物细胞器与古建构件爆炸拆解
   */
  function createExplodedPedestal(opts) {
    const o = Object.assign({ radius: 3.1, height: 0.42, baseColor: 0x1a2233, ringColor: 0xe6b862, pos: [0.3, -1.35, 0] }, opts || {});
    const root = new THREE.Group();
    root.position.set(o.pos[0], o.pos[1], o.pos[2]);

    const baseMat = new THREE.MeshStandardMaterial({ color: o.baseColor, roughness: 0.35, metalness: 0.65 });
    const trimMat = new THREE.MeshStandardMaterial({ color: o.ringColor, roughness: 0.24, metalness: 0.88 });
    const plinth1 = new THREE.Mesh(new THREE.CylinderGeometry(o.radius, o.radius * 1.08, o.height, 48), baseMat);
    plinth1.position.y = o.height / 2; plinth1.receiveShadow = true;
    const plinth2 = new THREE.Mesh(new THREE.CylinderGeometry(o.radius * 0.86, o.radius * 0.9, 0.12, 48), baseMat);
    plinth2.position.y = o.height + 0.06; plinth2.receiveShadow = true;
    const glowRing = new THREE.Mesh(
      new THREE.TorusGeometry(o.radius * 0.89, 0.028, 12, 72),
      new THREE.MeshBasicMaterial({ color: o.ringColor, transparent: true, opacity: 0.85 })
    );
    glowRing.rotation.x = Math.PI / 2; glowRing.position.y = o.height + 0.13;
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(o.radius * 1.04, 0.018, 10, 72), trimMat);
    outerRing.rotation.x = Math.PI / 2; outerRing.position.y = 0.04;

    const stage = new THREE.Group();
    stage.position.y = o.height + 0.15;
    root.add(plinth1, plinth2, glowRing, outerRing, stage);
    return { root: root, stage: stage, glowRing: glowRing };
  }

  /**
   * 载体 3：微缩切面沙盘方块（Isometric Diorama）
   * 含三层地质剖面（岩层、土壤层、顶面地形块），适合文旅、地理生态、城市规划
   */
  function createIsometricDiorama(opts) {
    const o = Object.assign({ width: 8.6, depth: 6.4, rockColor: 0x333a47, soilColor: 0x6b4e38, topTexture: null, topColor: 0x5c7554, pos: [0.3, -1.25, 0] }, opts || {});
    const root = new THREE.Group();
    root.position.set(o.pos[0], o.pos[1], o.pos[2]);

    const rock = new THREE.Mesh(new THREE.BoxGeometry(o.width, 0.55, o.depth), new THREE.MeshStandardMaterial({ color: o.rockColor, roughness: 0.92 }));
    rock.position.y = -0.52; rock.receiveShadow = true;
    const soil = new THREE.Mesh(new THREE.BoxGeometry(o.width + 0.04, 0.28, o.depth + 0.04), new THREE.MeshStandardMaterial({ color: o.soilColor, roughness: 0.88 }));
    soil.position.y = -0.11; soil.receiveShadow = true;
    const topMat = o.topTexture
      ? new THREE.MeshStandardMaterial({ map: o.topTexture, roughness: 0.84 })
      : new THREE.MeshStandardMaterial({ color: o.topColor, roughness: 0.84 });
    const topSlab = new THREE.Mesh(new THREE.BoxGeometry(o.width + 0.08, 0.14, o.depth + 0.08), topMat);
    topSlab.position.y = 0.1; topSlab.receiveShadow = true;

    const stage = new THREE.Group();
    stage.position.y = 0.18;
    root.add(rock, soil, topSlab, stage);
    return { root: root, stage: stage, topSlab: topSlab };
  }

  /**
   * 载体 4：3D 空间展廊 / 时间长廊（Spatial Gallery）
   * 沿 -Z 轴纵深排布章节展站，翻页即镜头沿轨道平滑漫游穿越
   */
  function createSpatialGallery(opts) {
    const o = Object.assign({ stationCount: 7, spacing: 11.5, floorColor: 0x161b26, railColor: 0xe2b86b }, opts || {});
    const root = new THREE.Group();
    const totalLen = o.stationCount * o.spacing + 18;

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(18, totalLen),
      new THREE.MeshStandardMaterial({ color: o.floorColor, roughness: 0.35, metalness: 0.3 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, -1.4, -totalLen / 2 + 8);
    floor.receiveShadow = true;
    root.add(floor);

    // 两侧发光地坪导轨与拱门展框
    const railMat = new THREE.MeshBasicMaterial({ color: o.railColor, transparent: true, opacity: 0.5 });
    [-4.8, 4.8].forEach(function (rx) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, totalLen), railMat);
      rail.position.set(rx, -1.38, -totalLen / 2 + 8);
      root.add(rail);
    });

    const stations = [];
    for (let i = 0; i < o.stationCount; i++) {
      const z = -i * o.spacing;
      const st = new THREE.Group();
      st.position.set(0, -1.4, z);
      // 极简展厅门拱
      const pillarMat = new THREE.MeshStandardMaterial({ color: 0x262e40, roughness: 0.65 });
      const pL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 5.2, 0.35), pillarMat); pL.position.set(-5.2, 2.6, 0);
      const pR = pL.clone(); pR.position.x = 5.2;
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(10.68, 0.24, 0.38), pillarMat); lintel.position.set(0, 5.2, 0);
      st.add(pL, pR, lintel);
      root.add(st);
      stations.push(st);
    }
    return { root: root, stations: stations, spacing: o.spacing };
  }

  /**
   * 载体 5：3D 地球 / 星图与发光飞线网络（Globe & Network）
   * 支持经纬度转 3D 球面坐标与发光贝塞尔飞线弧光（Arcs）
   */
  function createGlobeNetwork(opts) {
    const o = Object.assign({ radius: 2.35, pos: [0.45, 0.15, 0], mapTexture: null, cloudTexture: null }, opts || {});
    const root = new THREE.Group();
    root.position.set(o.pos[0], o.pos[1], o.pos[2]);

    const globe = new THREE.Mesh(
      new THREE.SphereGeometry(o.radius, 52, 52),
      new THREE.MeshStandardMaterial({ map: o.mapTexture, color: o.mapTexture ? 0xffffff : 0x1c3d6e, roughness: 0.68, metalness: 0.12 })
    );
    const atmo = new THREE.Mesh(
      new THREE.SphereGeometry(o.radius * 1.07, 40, 40),
      new THREE.MeshBasicMaterial({ color: 0x67b8e8, transparent: true, opacity: 0.14, side: THREE.BackSide })
    );
    root.add(globe, atmo);

    let clouds = null;
    if (o.cloudTexture) {
      clouds = new THREE.Mesh(
        new THREE.SphereGeometry(o.radius * 1.018, 42, 42),
        new THREE.MeshStandardMaterial({ map: o.cloudTexture, transparent: true, opacity: 0.65, depthWrite: false })
      );
      root.add(clouds);
    }

    function latLonToVec3(lat, lon, r) {
      const phi = (90 - lat) * (Math.PI / 180);
      const theta = (lon + 180) * (Math.PI / 180);
      const rr = r || o.radius;
      return new THREE.Vector3(-rr * Math.sin(phi) * Math.cos(theta), rr * Math.cos(phi), rr * Math.sin(phi) * Math.sin(theta));
    }

    function addFlightArc(lat1, lon1, lat2, lon2, colorHex, heightBoost) {
      const a = latLonToVec3(lat1, lon1, o.radius * 1.01);
      const b = latLonToVec3(lat2, lon2, o.radius * 1.01);
      const mid = a.clone().add(b).multiplyScalar(0.5).normalize().multiplyScalar(o.radius * (1.22 + (heightBoost || 0.12)));
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      const arc = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 40, 0.022, 8, false),
        new THREE.MeshBasicMaterial({ color: colorHex || 0xe6bc70, transparent: true, opacity: 0.88 })
      );
      const pinGeo = new THREE.SphereGeometry(0.055, 12, 12);
      const pinMat = new THREE.MeshBasicMaterial({ color: colorHex || 0xffdf8c });
      const p1 = new THREE.Mesh(pinGeo, pinMat); p1.position.copy(a);
      const p2 = new THREE.Mesh(pinGeo, pinMat); p2.position.copy(b);
      root.add(arc, p1, p2);
      return { arc: arc, curve: curve };
    }

    return { root: root, globe: globe, clouds: clouds, latLonToVec3: latLonToVec3, addFlightArc: addFlightArc };
  }

  /**
   * 载体 6：3D 真实科学实验工作台（Lab Workbench）
   * 含暗黑耐腐蚀理化台面、精密金属刻度光具座导轨，适合光学/电学/力学/化学实验
   */
  function createLabWorkbench(opts) {
    const o = Object.assign({ width: 10.8, depth: 5.8, deskColor: 0x1e2430, railColor: 0x9aa8be, pos: [0.3, -1.25, 0] }, opts || {});
    const root = new THREE.Group();
    root.position.set(o.pos[0], o.pos[1], o.pos[2]);

    const desk = new THREE.Mesh(
      new THREE.BoxGeometry(o.width, 0.36, o.depth),
      new THREE.MeshStandardMaterial({ color: o.deskColor, roughness: 0.42, metalness: 0.25 })
    );
    desk.position.y = -0.18; desk.receiveShadow = true;

    // 精密金属刻度导轨（光具座 / 气垫导轨底座）
    const railMat = new THREE.MeshStandardMaterial({ color: o.railColor, roughness: 0.28, metalness: 0.82 });
    const rail = new THREE.Mesh(new THREE.BoxGeometry(o.width * 0.84, 0.14, 0.56), railMat);
    rail.position.set(0, 0.07, 0.2); rail.receiveShadow = true;

    // 刻度标线
    const tickMat = new THREE.MeshBasicMaterial({ color: 0xe2b86b });
    for (let x = -4.2; x <= 4.21; x += 0.6) {
      const tk = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.01, 0.18), tickMat);
      tk.position.set(x, 0.145, 0.4);
      root.add(tk);
    }

    const stage = new THREE.Group();
    stage.position.y = 0.14;
    root.add(desk, rail, stage);
    return { root: root, stage: stage, desk: desk, rail: rail };
  }

  global.PF3D = {
    smootherstep: smootherstep,
    applyProceduralEnv: applyProceduralEnv,
    createSculptedBook: createSculptedBook,
    createExplodedPedestal: createExplodedPedestal,
    createIsometricDiorama: createIsometricDiorama,
    createSpatialGallery: createSpatialGallery,
    createGlobeNetwork: createGlobeNetwork,
    createLabWorkbench: createLabWorkbench,
    createVolumetricBeam: createVolumetricBeam,
    createParticleBurst: createParticleBurst,
    makePageEdgeTexture: makePageEdgeTexture,
    getPageArchY: getPageArchY
  };
})(window);
