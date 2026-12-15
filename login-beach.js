import * as THREE from 'three';

const host = document.getElementById('beach3d');
if (host) {
  try {
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xc8e8e9, 28, 100);
    const camera = new THREE.PerspectiveCamera(43, 1, .1, 150);
    camera.position.set(0, 8, 19);
    camera.lookAt(0, 1.3, -8);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(renderer.domElement);

    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(100, 32, 20),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: { topColor: { value: new THREE.Color('#8dcbd9') }, horizonColor: { value: new THREE.Color('#f5ddba') } },
        vertexShader: 'varying vec3 vWorld; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vWorld=w.xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: 'uniform vec3 topColor; uniform vec3 horizonColor; varying vec3 vWorld; void main(){ float h=smoothstep(-.08,.52,normalize(vWorld).y); gl_FragColor=vec4(mix(horizonColor,topColor,h),1.0); }'
      })
    );
    scene.add(sky);

    scene.add(new THREE.HemisphereLight(0xe8fbff, 0x897553, 2.0));
    const sunLight = new THREE.DirectionalLight(0xffedcf, 2.2);
    sunLight.position.set(-7, 14, 5);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    scene.add(sunLight);

    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(1.05, 32, 24),
      new THREE.MeshBasicMaterial({ color: 0xffe6bb })
    );
    sun.position.set(8, 6.5, -37);
    scene.add(sun);

    const sandMaterial = new THREE.MeshStandardMaterial({ color: 0xe6c89c, roughness: 1 });
    const sand = new THREE.Mesh(new THREE.PlaneGeometry(130, 100), sandMaterial);
    sand.rotation.x = -Math.PI / 2;
    sand.position.set(0, -.18, 39);
    sand.receiveShadow = true;
    scene.add(sand);

    const seaMaterial = new THREE.MeshPhysicalMaterial({
      color: 0x398f9b, roughness: .25, metalness: .08, clearcoat: .45, clearcoatRoughness: .35,
      transparent: false
    });
    seaMaterial.onBeforeCompile = shader => {
      shader.uniforms.uTime = { value: 0 };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z += sin(position.x * 0.22 + uTime * 1.2) * 0.12 + sin(position.y * 0.33 - uTime * 0.9) * 0.08;');
      seaMaterial.userData.shader = shader;
    };
    seaMaterial.customProgramCacheKey = () => 'our-memory-ocean-waves';
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(130, 82, 150, 90), seaMaterial);
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(0, -.11, -27);
    sea.receiveShadow = true;
    scene.add(sea);

    const foamLines = [];
    for (let row = 0; row < 5; row++) {
      const points = [];
      for (let i = 0; i <= 100; i++) {
        const x = -42 + i * .84;
        points.push(new THREE.Vector3(x, -.045, -5 - row * 4 + Math.sin(x * .12 + row) * .28));
      }
      const geometry = new THREE.BufferGeometry().setFromPoints(points);
      const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 0xe5f4e8, transparent: true, opacity: .3 - row * .025 }));
      line.userData.baseZ = -5 - row * 4;
      line.userData.phase = row * 1.3;
      scene.add(line);
      foamLines.push(line);
    }

    const rippleMaterial = new THREE.MeshBasicMaterial({ color: 0xf6e5c5, transparent: true, opacity: .22 });
    for (let i = 0; i < 11; i++) {
      const ripple = new THREE.Mesh(new THREE.TorusGeometry(2.2 + i % 3, .012, 5, 70, Math.PI), rippleMaterial);
      ripple.rotation.x = -Math.PI / 2;
      ripple.position.set(-23 + i * 4.5, -.158, 2 + (i % 4) * 4);
      scene.add(ripple);
    }

    const shellMat = new THREE.MeshStandardMaterial({ color: 0xf4e2c6, roughness: .74, metalness: .02 });
    for (const [x, z, s] of [[-5, 9, .55], [7, 13, .42], [2, 5, .34], [-10, 17, .3]]) {
      const shell = new THREE.Mesh(new THREE.SphereGeometry(s, 18, 14), shellMat);
      shell.scale.set(1.35, .43, .82);
      shell.position.set(x, -.18 + s * .2, z);
      shell.rotation.y = x * .1;
      shell.castShadow = true;
      scene.add(shell);
    }

    const resize = () => {
      const width = host.clientWidth || window.innerWidth;
      const height = host.clientHeight || window.innerHeight;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };
    window.addEventListener('resize', resize);
    resize();

    const clock = new THREE.Clock();
    const animate = () => {
      requestAnimationFrame(animate);
      const time = clock.getElapsedTime();
      if (seaMaterial.userData.shader) seaMaterial.userData.shader.uniforms.uTime.value = time;
      foamLines.forEach((line, i) => {
        line.position.z = Math.sin(time * .28 + line.userData.phase) * .22;
        line.material.opacity = .21 + Math.sin(time * .7 + i) * .08;
      });
      sun.position.y = 6.5 + Math.sin(time * .12) * .12;
      renderer.render(scene, camera);
    };
    animate();
  } catch (error) {
    host.classList.add('beach-fallback');
  }
}
