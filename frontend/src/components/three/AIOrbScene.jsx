import { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Sparkles } from '@react-three/drei';

function GlowingOrb({ thinking = false }) {
  const coreRef = useRef();
  const shellRef = useRef();
  const ring1Ref = useRef();
  const ring2Ref = useRef();

  useFrame((_, delta) => {
    const mult = thinking ? 2.6 : 1;
    if (coreRef.current) {
      coreRef.current.rotation.y += delta * 0.5 * mult;
    }
    if (shellRef.current) {
      shellRef.current.rotation.y -= delta * 0.3 * mult;
      shellRef.current.rotation.x += delta * 0.18 * mult;
    }
    if (ring1Ref.current) {
      ring1Ref.current.rotation.z += delta * 0.7 * mult;
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.x -= delta * 0.55 * mult;
    }
  });

  return (
    <group>
      {/* Inner core */}
      <mesh ref={coreRef}>
        <sphereGeometry args={[0.72, 32, 32]} />
        <meshStandardMaterial
          color="#19d879"
          emissive={thinking ? '#38bdf8' : '#19d879'}
          emissiveIntensity={thinking ? 1.8 : 1.15}
          roughness={0.18}
          metalness={0.6}
        />
      </mesh>

      {/* Outer geodesic wireframe */}
      <mesh ref={shellRef}>
        <icosahedronGeometry args={[1.08, 1]} />
        <meshBasicMaterial color="#38bdf8" wireframe transparent opacity={0.45} />
      </mesh>

      {/* Orbiting telemetry rings */}
      <mesh ref={ring1Ref} rotation={[Math.PI / 3, 0.4, 0]}>
        <torusGeometry args={[1.38, 0.025, 10, 64]} />
        <meshBasicMaterial color="#19d879" transparent opacity={0.75} />
      </mesh>

      <mesh ref={ring2Ref} rotation={[-Math.PI / 4, -0.2, 0]}>
        <torusGeometry args={[1.62, 0.018, 10, 64]} />
        <meshBasicMaterial color="#facc15" transparent opacity={0.45} />
      </mesh>

      <Sparkles
        count={55}
        scale={4.2}
        size={1.7}
        speed={thinking ? 0.9 : 0.3}
        color={thinking ? '#38bdf8' : '#19d879'}
        opacity={0.7}
      />
    </group>
  );
}

export default function AIOrbScene({ thinking = false }) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      camera={{ position: [0, 0, 4.6], fov: 42 }}
      gl={{ antialias: true, alpha: true }}
      className="h-full w-full"
    >
      <ambientLight intensity={0.4} />
      <pointLight position={[3, 3, 4]} intensity={20} color="#38bdf8" decay={2} />
      <pointLight position={[-3, -2, 3]} intensity={14} color="#19d879" decay={2} />
      <GlowingOrb thinking={thinking} />
    </Canvas>
  );
}
