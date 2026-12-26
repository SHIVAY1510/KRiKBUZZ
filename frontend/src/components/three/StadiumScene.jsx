import { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, Sparkles } from '@react-three/drei';
import * as THREE from 'three';

function CricketBall({ position = [-0.15, 2.0, 2.9], scale = 1.25 }) {
  const ballRef = useRef();
  const [hovered, setHovered] = useState(false);

  useFrame((_, delta) => {
    if (ballRef.current) {
      const spin = hovered ? 1.85 : 0.72;
      ballRef.current.rotation.y += delta * spin;
      ballRef.current.rotation.x += delta * (hovered ? 0.55 : 0.24);
      const targetScale = hovered ? scale * 1.14 : scale;
      ballRef.current.scale.lerp(
        new THREE.Vector3(targetScale, targetScale, targetScale),
        0.12
      );
    }
  });

  return (
    <Float speed={1.9} rotationIntensity={0.28} floatIntensity={0.4}>
      <group
        ref={ballRef}
        position={position}
        scale={scale}
        onPointerOver={() => {
          setHovered(true);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = 'auto';
        }}
      >
        {/* Glossy crimson leather ball */}
        <mesh castShadow>
          <sphereGeometry args={[1.05, 48, 48]} />
          <meshStandardMaterial
            color={hovered ? '#e11d48' : '#c81e32'}
            roughness={hovered ? 0.14 : 0.2}
            metalness={hovered ? 0.35 : 0.22}
            emissive={hovered ? '#19d879' : '#520812'}
            emissiveIntensity={hovered ? 0.32 : 0.45}
          />
        </mesh>

        {/* Primary stitched white seam */}
        <mesh rotation={[Math.PI / 2, 0.2, 0]}>
          <torusGeometry args={[1.055, 0.036, 12, 64]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.5} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0.2, 0]} position={[0, 0.058, 0]}>
          <torusGeometry args={[1.052, 0.016, 8, 64]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.6} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0.2, 0]} position={[0, -0.058, 0]}>
          <torusGeometry args={[1.052, 0.016, 8, 64]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.6} />
        </mesh>
      </group>
    </Float>
  );
}

function Stumps({ z = 2.2 }) {
  const xs = [-0.22, 0, 0.22];
  return (
    <group position={[0, 0.42, z]}>
      {xs.map((x) => (
        <mesh key={x} position={[x, 0, 0]}>
          <cylinderGeometry args={[0.025, 0.025, 0.85, 8]} />
          <meshStandardMaterial color="#f5e1a4" roughness={0.55} />
        </mesh>
      ))}
      {/* Bails */}
      <mesh position={[-0.11, 0.44, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.016, 0.016, 0.2, 6]} />
        <meshStandardMaterial color="#facc15" roughness={0.4} />
      </mesh>
      <mesh position={[0.11, 0.44, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.016, 0.016, 0.2, 6]} />
        <meshStandardMaterial color="#facc15" roughness={0.4} />
      </mesh>
    </group>
  );
}

function FloodlightTower({ position, rotationY = 0 }) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 4.4, 0]}>
        <cylinderGeometry args={[0.1, 0.18, 8.8, 8]} />
        <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.35} />
      </mesh>
      <mesh position={[0, 8.65, 0.35]} rotation={[0.35, 0, 0]}>
        <boxGeometry args={[2.3, 0.92, 0.3]} />
        <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, 8.62, 0.52]} rotation={[0.35, 0, 0]}>
        <planeGeometry args={[2.1, 0.72]} />
        <meshBasicMaterial color="#f0f9ff" />
      </mesh>
      <pointLight position={[0, 8.2, 1.2]} intensity={42} distance={30} color="#e0f2fe" decay={2} />
    </group>
  );
}

function StadiumBowl() {
  const turfMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#0e5c3e',
        roughness: 0.85,
        metalness: 0.05,
      }),
    []
  );

  return (
    <group position={[0, -1.65, 0]}>
      {/* Brighter emerald cricket outfield */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[15.5, 64]} />
        <primitive object={turfMat} attach="material" />
      </mesh>

      {/* Alternating mowed turf concentric rings */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <ringGeometry args={[3.5, 5.8, 64]} />
        <meshStandardMaterial color="#12704c" roughness={0.85} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <ringGeometry args={[8.2, 11.4, 64]} />
        <meshStandardMaterial color="#12704c" roughness={0.85} />
      </mesh>

      {/* Inner 30-yard circle */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[5.8, 5.95, 64]} />
        <meshBasicMaterial color="#f8fafc" transparent opacity={0.55} />
      </mesh>

      {/* Glowing boundary rope */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.032, 0]}>
        <ringGeometry args={[11.6, 11.84, 72]} />
        <meshBasicMaterial color="#19d879" transparent opacity={0.9} />
      </mesh>

      {/* Detailed central pitch strip */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]}>
        <planeGeometry args={[2.1, 6.2]} />
        <meshStandardMaterial color="#d2b482" roughness={0.9} />
      </mesh>

      {/* Popping & bowling creases */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.034, 2.2]}>
        <planeGeometry args={[2.0, 0.07]} />
        <meshBasicMaterial color="#f8fafc" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.034, -2.2]}>
        <planeGeometry args={[2.0, 0.07]} />
        <meshBasicMaterial color="#f8fafc" />
      </mesh>

      {/* Return crease lines */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.78, 0.034, 2.2]}>
        <planeGeometry args={[0.06, 0.9]} />
        <meshBasicMaterial color="#f8fafc" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.78, 0.034, 2.2]}>
        <planeGeometry args={[0.06, 0.9]} />
        <meshBasicMaterial color="#f8fafc" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.78, 0.034, -2.2]}>
        <planeGeometry args={[0.06, 0.9]} />
        <meshBasicMaterial color="#f8fafc" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.78, 0.034, -2.2]}>
        <planeGeometry args={[0.06, 0.9]} />
        <meshBasicMaterial color="#f8fafc" />
      </mesh>

      {/* Wooden stumps & golden bails at both ends */}
      <Stumps z={2.45} />
      <Stumps z={-2.45} />

      {/* Lower stadium bowl tier */}
      <mesh position={[0, 1.45, 0]}>
        <cylinderGeometry args={[16, 14.2, 2.9, 64, 1, true]} />
        <meshStandardMaterial color="#132038" side={THREE.BackSide} roughness={0.82} />
      </mesh>

      {/* Glowing LED perimeter advertising halo */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.25, 0]}>
        <torusGeometry args={[14.2, 0.08, 10, 72]} />
        <meshBasicMaterial color="#19d879" transparent opacity={0.7} />
      </mesh>

      {/* Roof sky halo */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 2.9, 0]}>
        <torusGeometry args={[16, 0.1, 12, 72]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.65} />
      </mesh>

      <FloodlightTower position={[-10.5, 0, -9.5]} rotationY={Math.PI / 4} />
      <FloodlightTower position={[10.5, 0, -9.5]} rotationY={-Math.PI / 4} />
      <FloodlightTower position={[-11.5, 0, 4.5]} rotationY={Math.PI / 1.6} />
      <FloodlightTower position={[11.5, 0, 4.5]} rotationY={-Math.PI / 1.6} />
    </group>
  );
}

function CameraRig() {
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const targetX = Math.sin(t * 0.18) * 1.1 + state.pointer.x * 0.7;
    const targetY = 3.0 + state.pointer.y * 0.35;
    state.camera.position.x = THREE.MathUtils.lerp(state.camera.position.x, targetX, 0.04);
    state.camera.position.y = THREE.MathUtils.lerp(state.camera.position.y, targetY, 0.04);
    state.camera.lookAt(0, 0.4, 0);
  });
  return null;
}

export default function StadiumScene({ ballScale = 1.18, ballPosition = [-0.15, 1.85, 2.8] }) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      camera={{ position: [0, 3.0, 10.6], fov: 44 }}
      gl={{ antialias: true, powerPreference: 'high-performance', alpha: true }}
      className="h-full w-full"
    >
      <color attach="background" args={['#081124']} />
      <fog attach="fog" args={['#081124', 18, 42]} />

      <hemisphereLight args={['#bae6fd', '#0e5c3e', 0.9]} />
      <ambientLight intensity={0.7} color="#e2e8f0" />
      <directionalLight position={[6, 12, 8]} intensity={2.2} color="#ffffff" />
      <directionalLight position={[-6, 7, -4]} intensity={1.2} color="#19d879" />
      <pointLight position={[-0.2, 2.8, 5.2]} intensity={28} distance={14} color="#f8fafc" decay={2} />

      <StadiumBowl />
      <CricketBall position={ballPosition} scale={ballScale} />

      <Sparkles count={130} scale={[19, 9, 17]} size={2.0} speed={0.28} color="#19d879" opacity={0.5} />
      <Sparkles count={65} scale={[16, 7, 14]} size={1.5} speed={0.22} color="#38bdf8" opacity={0.4} />

      <CameraRig />
    </Canvas>
  );
}
