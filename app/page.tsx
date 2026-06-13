"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import * as THREE from "three";

type Gender = "여성" | "남성" | "기타";
type SkinType = "건성" | "중성" | "지성";
type Outdoor = "0~5시간" | "5~10시간" | "10~20시간" | "20시간 이상";
type Sunscreen = "사용 안함" | "가끔 사용" | "매일 사용";
type Spf = "없음" | "15" | "30" | "50+";
type Frequency = "거의 없음" | "주 1~2회" | "주 3~4회" | "주 5회 이상";

type Inputs = {
  age: number;
  gender: Gender;
  skinType: SkinType;
  outdoor: Outdoor;
  sunscreen: Sunscreen;
  spf: Spf;
  hat: boolean;
  smoking: boolean;
  sleep: number;
  exercise: Frequency;
  uvIndex: number;
  wavelength: number;
};

type Result = {
  weeklyUv: number;
  photonEnergyEv: number;
  photonEnergyJ: number;
  relativeUvPower: number;
  dnaDamage: number;
  repairBurden: number;
  mutationLoad: number;
  collagen: number;
  photoaging: number;
  skinAge: number;
  cancerRisk: "낮음" | "보통" | "높음";
  riskText: string;
};

const COL1A1_SEQUENCE = "GEAGPQGPRGSEGPQGVRGEPGPPGPA";
const H = 6.62607015e-34;
const C = 2.99792458e8;
const EV = 1.602176634e-19;

const initialInputs: Inputs = {
  age: 17,
  gender: "여성",
  skinType: "중성",
  outdoor: "5~10시간",
  sunscreen: "가끔 사용",
  spf: "30",
  hat: false,
  smoking: false,
  sleep: 6.5,
  exercise: "주 1~2회",
  uvIndex: 6,
  wavelength: 315
};

const outdoorHours: Record<Outdoor, number> = {
  "0~5시간": 2.5,
  "5~10시간": 7.5,
  "10~20시간": 15,
  "20시간 이상": 25
};

const sunscreenFactor: Record<Sunscreen, number> = {
  "사용 안함": 1,
  "가끔 사용": 0.72,
  "매일 사용": 0.46
};

const spfFactor: Record<Spf, number> = {
  "없음": 1,
  "15": 0.78,
  "30": 0.58,
  "50+": 0.42
};

const skinSensitivity: Record<SkinType, number> = {
  "건성": 1.08,
  "중성": 1,
  "지성": 0.96
};

const exerciseFactor: Record<Frequency, number> = {
  "거의 없음": 1.12,
  "주 1~2회": 1.02,
  "주 3~4회": 0.9,
  "주 5회 이상": 0.86
};

const explanations = {
  uv: {
    title: "파장과 에너지",
    body: "자외선 광자 에너지는 E = hc/λ로 계산합니다. λ가 짧을수록 광자 하나의 에너지가 커지므로, 같은 UV Index에서도 짧은 파장은 DNA와 단백질 구조에 더 큰 손상 압력을 줄 수 있습니다."
  },
  dna: {
    title: "COL1A1 서열 손상 시각화",
    body: "제공된 COL1A1 서열을 3D 입자 배열로 표현했습니다. 연구 가정에 따라 왼쪽 끝 G와 오른쪽 끝 A가 먼저 분해되어 서열 양 끝에서 구조 파괴가 시작되는 방식으로 표시했습니다."
  },
  collagen: {
    title: "콜라겐 변성과 COL1A1",
    body: "COL1A1은 I형 콜라겐 삼중나선 형성에 중요한 구성 요소입니다. UV 노출은 ROS와 MMP 증가를 통해 콜라겐 합성을 낮추고 분해를 높이며, 앱은 C = 100e^(-kU) 모델로 잔존율을 추정합니다."
  },
  photoaging: {
    title: "광노화",
    body: "광노화는 반복적인 자외선 노출로 DNA 손상, 콜라겐 감소, 탄력 저하, 주름 형성이 누적되는 과정입니다. 점수는 UV, SPF, 흡연, 수면, 운동을 종합한 교육용 지표입니다."
  },
  risk: {
    title: "교육용 위험도",
    body: "피부암 위험도는 DNA 손상도, 주간 UV 노출량, 흡연 여부를 단순화해 낮음/보통/높음으로 나눈 교육용 추정치입니다. 실제 진단이나 개인 위험도 평가는 의료 전문가의 판단이 필요합니다."
  }
};

function clamp(value: number, min = 0, max = 100) {
  return Math.min(max, Math.max(min, value));
}

function calculatePhotonEnergy(wavelengthNm: number) {
  const wavelengthM = wavelengthNm * 1e-9;
  const joule = (H * C) / wavelengthM;
  return { joule, ev: joule / EV };
}

function uvBand(wavelength: number) {
  if (wavelength < 280) return "UVC";
  if (wavelength < 315) return "UVB";
  return "UVA";
}

function calculate(inputs: Inputs): Result {
  const protection = sunscreenFactor[inputs.sunscreen] * spfFactor[inputs.spf] * (inputs.hat ? 0.82 : 1);
  const energy = calculatePhotonEnergy(inputs.wavelength);
  const energyFactor = energy.ev / calculatePhotonEnergy(365).ev;
  const weeklyUv = inputs.uvIndex * outdoorHours[inputs.outdoor] * protection * skinSensitivity[inputs.skinType] * energyFactor;
  const relativeUvPower = inputs.uvIndex * energy.ev * protection;
  const sleepPenalty = inputs.sleep < 7 ? (7 - inputs.sleep) * 3.8 : Math.max(-4, (inputs.sleep - 7) * -1.5);
  const smokingPenalty = inputs.smoking ? 14 : 0;
  const exerciseModifier = exerciseFactor[inputs.exercise];
  const shortWavePenalty = inputs.wavelength < 315 ? 7 : inputs.wavelength < 340 ? 3 : 0;

  const dnaDamage = clamp(100 * (1 - Math.exp(-0.018 * weeklyUv)) + smokingPenalty * 0.45 + Math.max(0, sleepPenalty) + shortWavePenalty);
  const repairBurden = clamp(dnaDamage * 0.82 + Math.max(0, sleepPenalty) * 1.4);
  const mutationLoad = clamp(dnaDamage * 0.48 + weeklyUv * 0.12 + smokingPenalty);

  const k = 0.0115 * exerciseModifier + (inputs.smoking ? 0.004 : 0) + (inputs.sleep < 6 ? 0.002 : 0);
  const collagen = clamp(100 * Math.exp(-k * weeklyUv), 18, 100);
  const photoaging = clamp(
    weeklyUv * 0.85 +
      (100 - collagen) * 0.38 +
      dnaDamage * 0.3 +
      smokingPenalty +
      Math.max(0, sleepPenalty) * 1.4 +
      (exerciseModifier - 0.86) * 16
  );

  const skinAge = Math.max(inputs.age, Math.round(inputs.age + photoaging / 9 + (100 - collagen) / 14 + (inputs.smoking ? 2 : 0)));
  const riskScore = dnaDamage * 0.62 + weeklyUv * 0.23 + (inputs.smoking ? 8 : 0);
  const cancerRisk = riskScore > 58 ? "높음" : riskScore > 32 ? "보통" : "낮음";

  return {
    weeklyUv,
    photonEnergyEv: energy.ev,
    photonEnergyJ: energy.joule,
    relativeUvPower,
    dnaDamage,
    repairBurden,
    mutationLoad,
    collagen,
    photoaging,
    skinAge,
    cancerRisk,
    riskText: cancerRisk === "높음" ? "반복 노출 관리 필요" : cancerRisk === "보통" ? "보호 습관 개선 권장" : "상대적으로 낮은 추정치"
  };
}

function makeImprovedInputs(inputs: Inputs): Inputs {
  return { ...inputs, sunscreen: "매일 사용", spf: "50+", sleep: 8, exercise: "주 3~4회" };
}

function timeline(inputs: Inputs) {
  const now = calculate(inputs);
  return [0, 5, 10, 20].map((year) => {
    const agingMultiplier = 1 + year * 0.035;
    const cumulativeUv = now.weeklyUv * 52 * year * 0.018;
    return {
      year: year === 0 ? "현재" : `${year}년 후`,
      collagen: Number(clamp(now.collagen * Math.exp(-0.0065 * cumulativeUv * agingMultiplier), 8, 100).toFixed(1)),
      dna: Number(clamp(now.dnaDamage + year * (now.weeklyUv * 0.16 + (inputs.smoking ? 1.1 : 0))).toFixed(1)),
      photoaging: Number(clamp(now.photoaging + year * (now.weeklyUv * 0.09 + (100 - now.collagen) * 0.018)).toFixed(1))
    };
  });
}

function SequenceBreak3D({ result, wavelength }: { result: Result; wavelength: number }) {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, mount.clientWidth / mount.clientHeight, 0.1, 1000);
    camera.position.set(0, 3.8, 17);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    mount.appendChild(renderer.domElement);

    const group = new THREE.Group();
    scene.add(group);

    const light = new THREE.DirectionalLight(0xffffff, 2.4);
    light.position.set(4, 8, 8);
    scene.add(light);
    scene.add(new THREE.AmbientLight(0x88aaff, 1.2));

    const chars = COL1A1_SEQUENCE.split("");
    const baseGeometry = new THREE.SphereGeometry(0.2, 32, 32);
    const connectorMaterial = new THREE.MeshStandardMaterial({ color: 0x6ee7f9, roughness: 0.35, transparent: true, opacity: 0.92 });
    const healthyMaterial = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.25, metalness: 0.15 });
    const damagedMaterial = new THREE.MeshStandardMaterial({ color: 0xfb7185, emissive: 0x7f1d1d, emissiveIntensity: 0.45 });
    const warningMaterial = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0x78350f, emissiveIntensity: 0.25 });

    const residueSpheres: THREE.Mesh[] = [];
    const breakBonds: THREE.Mesh[] = [];
    const uvRays: THREE.Mesh[] = [];
    const points: THREE.Vector3[] = [];
    chars.forEach((_, index) => {
      const progress = index / (chars.length - 1);
      const angle = progress * Math.PI * 5.6;
      const x = (progress - 0.5) * 6.8;
      const y = Math.sin(angle) * 1.05;
      const z = Math.cos(angle) * 1.05;
      const isEdgeBreak = index === 0 || index === chars.length - 1;
      const isNearBreak = index === 1 || index === chars.length - 2;
      const sphere = new THREE.Mesh(baseGeometry, isEdgeBreak ? damagedMaterial : isNearBreak ? warningMaterial : healthyMaterial);
      sphere.position.set(x, y, z);
      sphere.scale.setScalar(isEdgeBreak ? 1.32 : isNearBreak ? 1.12 : 1);
      const centerDirection = progress < 0.5 ? -1 : 1;
      const distanceFromEdge = Math.min(index, chars.length - 1 - index);
      const spread = 1 - distanceFromEdge / Math.floor(chars.length / 2);
      sphere.userData = {
        basePosition: sphere.position.clone(),
        breakVector: new THREE.Vector3(centerDirection * (0.55 + spread * 1.55), 0.24 + spread * 0.5, (index % 2 === 0 ? 0.6 : -0.6) * (0.35 + spread)),
        originalY: sphere.position.y,
        index,
        edge: isEdgeBreak,
        damageOrder: distanceFromEdge
      };
      group.add(sphere);
      residueSpheres.push(sphere);
      points.push(new THREE.Vector3(x, y, z));

      if (index > 0) {
        const start = points[index - 1];
        const end = points[index];
        const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
        const length = start.distanceTo(end);
        const isBreakBond = true;
        const damageOrder = Math.min(index - 1, chars.length - 1 - index);
        const cylinder = new THREE.Mesh(
          new THREE.CylinderGeometry(index === 1 || index === chars.length - 1 ? 0.055 : 0.035, index === 1 || index === chars.length - 1 ? 0.055 : 0.035, length, 12),
          connectorMaterial.clone()
        );
        cylinder.position.copy(mid);
        cylinder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3().subVectors(end, start).normalize());
        cylinder.userData = { breakBond: isBreakBond, baseScaleY: 1, basePosition: mid.clone(), damageOrder };
        if (isBreakBond) breakBonds.push(cylinder);
        group.add(cylinder);
      }
    });

    const uvRayMaterial = new THREE.MeshBasicMaterial({ color: wavelength < 315 ? 0xf97316 : 0xa855f7, transparent: true, opacity: 0.7 });
    for (let i = 0; i < 9; i += 1) {
      const ray = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 7, 8), uvRayMaterial);
      ray.position.set(-4 + i, 3.2, -1.7);
      ray.rotation.z = Math.PI / 7;
      ray.userData = { startY: ray.position.y, lane: i };
      uvRays.push(ray);
      group.add(ray);
    }

    group.rotation.x = -0.16;
    group.scale.setScalar(0.92);
    let frameId = 0;
    const clock = new THREE.Clock();
    const wavelengthDamage = THREE.MathUtils.clamp((400 - wavelength) / 120, 0, 1);
    const damageStrength = THREE.MathUtils.clamp(result.dnaDamage / 100, 0, 1);
    const breakStrength = THREE.MathUtils.clamp(0.12 + wavelengthDamage * 0.72 + damageStrength * 0.34, 0.16, 1.2);
    const userRotation = { x: 0, y: 0 };
    const pointer = { dragging: false, x: 0, y: 0 };
    let cameraDistance = 17;

    const onPointerDown = (event: PointerEvent) => {
      pointer.dragging = true;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      mount.setPointerCapture(event.pointerId);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!pointer.dragging) return;
      const dx = event.clientX - pointer.x;
      const dy = event.clientY - pointer.y;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      userRotation.y += dx * 0.008;
      userRotation.x = THREE.MathUtils.clamp(userRotation.x + dy * 0.006, -0.65, 0.65);
    };

    const onPointerUp = (event: PointerEvent) => {
      pointer.dragging = false;
      if (mount.hasPointerCapture(event.pointerId)) {
        mount.releasePointerCapture(event.pointerId);
      }
    };

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      cameraDistance = THREE.MathUtils.clamp(cameraDistance + event.deltaY * 0.012, 9, 24);
    };

    mount.addEventListener("pointerdown", onPointerDown);
    mount.addEventListener("pointermove", onPointerMove);
    mount.addEventListener("pointerup", onPointerUp);
    mount.addEventListener("pointercancel", onPointerUp);
    mount.addEventListener("wheel", onWheel, { passive: false });

    const animate = () => {
      frameId = window.requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();
      const cycle = (elapsed % 4.2) / 4.2;
      const impact = THREE.MathUtils.smoothstep(cycle, 0.34, 0.58);
      const reset = THREE.MathUtils.smoothstep(cycle, 0.84, 1);
      const rawBreakProgress = clamp(impact * (1 - reset), 0, 1);
      const breakProgress = clamp(rawBreakProgress * breakStrength, 0, 1.15);
      const bondBreakProgress = clamp(rawBreakProgress * breakStrength, 0, 1);
      const shake = Math.sin(elapsed * 42) * 0.055 * (1 - Math.abs(0.55 - cycle)) * breakStrength;

      camera.position.z += (cameraDistance - camera.position.z) * 0.12;
      camera.lookAt(0, 0, 0);
      group.rotation.x = -0.16 + userRotation.x;
      group.rotation.y = userRotation.y + Math.sin(elapsed * 0.45) * 0.08;

      uvRays.forEach((ray) => {
        const lane = Number(ray.userData.lane);
        const drop = cycle < 0.7 ? cycle / 0.7 : 0;
        ray.position.y = Number(ray.userData.startY) - drop * (3.2 + breakStrength * 1.9) + Math.sin(elapsed * 5 + lane) * 0.035;
        const material = ray.material;
        if (material instanceof THREE.MeshBasicMaterial) {
          material.opacity = cycle < 0.72 ? 0.14 + drop * (0.42 + breakStrength * 0.45) : 0.1;
        }
      });

      residueSpheres.forEach((sphere) => {
        const basePosition = sphere.userData.basePosition as THREE.Vector3;
        const breakVector = sphere.userData.breakVector as THREE.Vector3;
        const damageOrder = Number(sphere.userData.damageOrder);
        const localProgress = clamp((breakProgress - damageOrder * 0.055) / 0.28, 0, 1);
        sphere.position.copy(basePosition).addScaledVector(breakVector, localProgress);
        sphere.position.y += Math.sin(elapsed * 12 + Number(sphere.userData.index)) * 0.04 + shake * localProgress;
        sphere.rotation.x += 0.025 + localProgress * 0.07;
        sphere.rotation.z += 0.015 + localProgress * 0.08;
      });

      breakBonds.forEach((bond) => {
        const material = bond.material;
        const flicker = 0.55 + Math.abs(Math.sin(elapsed * 34)) * 0.45;
        const damageOrder = Number(bond.userData.damageOrder);
        const localProgress = clamp((bondBreakProgress - damageOrder * 0.052) / 0.26, 0, 1);
        bond.scale.y = Math.max(0.05, 1 - localProgress * 0.96);
        bond.scale.x = 1 + localProgress * 1.9 * flicker;
        bond.scale.z = 1 + localProgress * 1.9 * flicker;
        if (material instanceof THREE.MeshStandardMaterial) {
          material.opacity = Math.max(0.08, 1 - localProgress * 1.05);
          material.color.lerpColors(new THREE.Color(0x6ee7f9), new THREE.Color(0xfb7185), localProgress);
          material.emissive.setHex(0x7f1d1d);
          material.emissiveIntensity = localProgress * impact * breakStrength * 1.8 * flicker;
        }
      });

      group.children.forEach((child) => {
        if (child instanceof THREE.Mesh && typeof child.userData.originalY === "number" && !child.userData.edge) {
          child.position.y = child.userData.originalY + Math.sin(Date.now() * 0.003 + child.userData.index) * 0.04;
        }
      });
      renderer.render(scene, camera);
    };

    const resize = () => {
      const width = mount.clientWidth;
      const height = mount.clientHeight;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    };

    window.addEventListener("resize", resize);
    animate();

    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener("resize", resize);
      mount.removeEventListener("pointerdown", onPointerDown);
      mount.removeEventListener("pointermove", onPointerMove);
      mount.removeEventListener("pointerup", onPointerUp);
      mount.removeEventListener("pointercancel", onPointerUp);
      mount.removeEventListener("wheel", onWheel);
      renderer.dispose();
      mount.removeChild(renderer.domElement);
      baseGeometry.dispose();
    };
  }, [result.dnaDamage, wavelength]);

  return (
    <div className="rounded-[1.5rem] border border-white/10 bg-slate-950/70 p-4">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-white">COL1A1 서열 3D 손상 모델</p>
          <p className="mt-1 text-xs leading-5 text-slate-300">왼쪽 끝 G와 오른쪽 끝 A에서 분해가 시작되는 연구 가정 반영</p>
        </div>
        <span className="rounded-full bg-rose-400/15 px-3 py-1 text-xs font-semibold text-rose-100">G ... A edge break</span>
      </div>
      <div ref={mountRef} className="mt-3 h-80 min-h-80 w-full touch-none overflow-hidden rounded-2xl bg-black/20 cursor-grab active:cursor-grabbing" />
      <p className="mt-2 text-xs leading-5 text-slate-400">마우스로 드래그하면 회전하고, 휠을 움직이면 확대/축소됩니다. 짧은 파장일수록 결합 파괴가 더 크게 나타납니다.</p>
      <div className="mt-4 flex flex-wrap gap-1.5">
        {COL1A1_SEQUENCE.split("").map((base, index) => {
          const edge = index === 0 || index === COL1A1_SEQUENCE.length - 1;
          const near = index === 1 || index === COL1A1_SEQUENCE.length - 2;
          return (
            <span
              key={`${base}-${index}`}
              className={`grid h-8 min-w-8 place-items-center rounded-lg border px-2 text-xs font-bold ${
                edge
                  ? "border-rose-300 bg-rose-400 text-white shadow-lg shadow-rose-950/40"
                  : near
                    ? "border-amber-300 bg-amber-300/80 text-slate-950"
                    : "border-sky-300/30 bg-sky-300/15 text-sky-100"
              }`}
            >
              {base}
            </span>
          );
        })}
      </div>
      <p className="mt-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 font-mono text-xs leading-5 text-slate-200">
        COL1A1 sequence: {COL1A1_SEQUENCE}
      </p>
    </div>
  );
}

function Gauge({ label, value, tone, inverse = false }: { label: string; value: number; tone: string; inverse?: boolean }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-4">
        <span className="text-sm font-medium text-slate-600 dark:text-slate-300">{label}</span>
        <span className="text-2xl font-semibold text-slate-950 dark:text-white">{Math.round(value)}%</span>
      </div>
      <div className="h-3 rounded-full bg-slate-200/80 dark:bg-slate-800">
        <motion.div className={`h-3 rounded-full ${tone}`} initial={{ width: 0 }} animate={{ width: `${clamp(value)}%` }} transition={{ duration: 0.8 }} />
      </div>
      <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">
        {inverse ? "높을수록 콜라겐 구조 안정성이 잘 유지된다는 뜻입니다." : "높을수록 손상 또는 진행도가 큰 교육용 추정값입니다."}
      </p>
    </div>
  );
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <label className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">{children}</label>;
}

function SelectField<T extends string>({ value, onChange, options }: { value: T; onChange: (value: T) => void; options: readonly T[] }) {
  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value as T)}
      className="mt-2 w-full rounded-2xl border border-slate-200 bg-white/85 px-4 py-3 text-sm text-slate-950 outline-none transition focus:border-sky-400 dark:border-slate-700 dark:bg-slate-950/70 dark:text-white"
    >
      {options.map((option) => (
        <option key={option}>{option}</option>
      ))}
    </select>
  );
}

function MetricCard({ title, value, detail, accent, onExplain }: { title: string; value: string; detail: string; accent: string; onExplain: () => void }) {
  return (
    <motion.div layout className="glass rounded-[1.5rem] p-5" whileHover={{ y: -3 }}>
      <div className={`mb-4 h-1.5 w-14 rounded-full ${accent}`} />
      <p className="text-sm text-slate-500 dark:text-slate-400">{title}</p>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-950 dark:text-white sm:text-3xl">{value}</p>
      <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{detail}</p>
      <button
        type="button"
        onClick={onExplain}
        className="mt-4 rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 transition hover:border-sky-300 hover:bg-sky-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-sky-950/40"
      >
        왜 이런 결과가 나왔나요?
      </button>
    </motion.div>
  );
}

function TwinVisual({ result, wavelength }: { result: Result; wavelength: number }) {
  return (
    <div className="relative overflow-hidden rounded-[2rem] border border-white/30 bg-slate-950 p-5 text-white shadow-glass sm:p-6">
      <div className="absolute inset-0 science-grid opacity-50" />
      <div className="relative z-10">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-sky-200">Digital Twin</p>
            <h2 className="mt-2 text-2xl font-semibold">UV-Skin Twin</h2>
          </div>
          <div className="w-fit rounded-full border border-sky-300/30 bg-sky-300/10 px-3 py-1 text-xs text-sky-100">
            {uvBand(wavelength)} {wavelength} nm
          </div>
        </div>

        <div className="mt-6 grid gap-4">
          <div className="space-y-3">
            {["각질층", "표피", "진피", "피하지방"].map((layer, index) => (
              <motion.div
                key={layer}
                className={[
                  "rounded-2xl border px-4 py-3",
                  index === 0 && "border-amber-200/30 bg-amber-300/20",
                  index === 1 && "border-rose-200/30 bg-rose-300/18",
                  index === 2 && "border-sky-200/30 bg-sky-300/16",
                  index === 3 && "border-emerald-200/30 bg-emerald-300/14"
                ]
                  .filter(Boolean)
                  .join(" ")}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.08 }}
              >
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-sm font-medium">{layer}</span>
                  <span className="text-xs text-white/70">
                    {index === 2 ? `COL1A1 안정성 ${Math.round(result.collagen)}%` : index === 1 ? `DNA 손상 ${Math.round(result.dnaDamage)}%` : "보호 장벽"}
                  </span>
                </div>
              </motion.div>
            ))}
          </div>
          <div className="min-w-0">
            <SequenceBreak3D result={result} wavelength={wavelength} />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const [inputs, setInputs] = useState<Inputs>(initialInputs);
  const [dark, setDark] = useState(false);
  const [compare, setCompare] = useState(false);
  const [explainKey, setExplainKey] = useState<keyof typeof explanations | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [mounted, setMounted] = useState(false);
  const reportRef = useRef<HTMLDivElement>(null);

  const result = useMemo(() => calculate(inputs), [inputs]);
  const improvedInputs = useMemo(() => makeImprovedInputs(inputs), [inputs]);
  const improved = useMemo(() => calculate(improvedInputs), [improvedInputs]);
  const currentTimeline = useMemo(() => timeline(inputs), [inputs]);
  const improvedTimeline = useMemo(() => timeline(improvedInputs), [improvedInputs]);
  const collagenChartData = currentTimeline.map((item, index) => ({ year: item.year, collagen: item.collagen, current: item.collagen, improved: improvedTimeline[index].collagen }));
  const dnaChartData = currentTimeline.map((item, index) => ({ year: item.year, dna: item.dna, current: item.dna, improved: improvedTimeline[index].dna }));
  const photoagingChartData = currentTimeline.map((item, index) => ({ year: item.year, photoaging: item.photoaging, current: item.photoaging, improved: improvedTimeline[index].photoaging }));

  const update = <K extends keyof Inputs>(key: K, value: Inputs[K]) => setInputs((current) => ({ ...current, [key]: value }));

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const downloadPdf = async () => {
    if (!reportRef.current) return;
    setIsGenerating(true);
    const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);
    const canvas = await html2canvas(reportRef.current, { scale: 2, backgroundColor: dark ? "#05070d" : "#f8fafc" });
    const imageData = canvas.toDataURL("image/png");
    const pdf = new jsPDF("p", "mm", "a4");
    const width = pdf.internal.pageSize.getWidth();
    const height = (canvas.height * width) / canvas.width;
    let position = 0;
    pdf.addImage(imageData, "PNG", 0, position, width, height);
    let remaining = height - pdf.internal.pageSize.getHeight();
    while (remaining > 0) {
      position -= pdf.internal.pageSize.getHeight();
      pdf.addPage();
      pdf.addImage(imageData, "PNG", 0, position, width, height);
      remaining -= pdf.internal.pageSize.getHeight();
    }
    pdf.save("UV-Skin-Twin-report.pdf");
    setIsGenerating(false);
  };

  return (
    <main className={dark ? "dark" : ""}>
      <div className="min-h-screen px-4 py-5 text-slate-950 transition-colors dark:text-white sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <header className="no-print mb-6 flex flex-col gap-4 rounded-[2rem] border border-white/40 bg-white/60 p-5 shadow-glass backdrop-blur-2xl dark:border-slate-800 dark:bg-slate-950/45 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-600 dark:text-sky-300">Education Simulator</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight md:text-5xl">UV-Skin Twin</h1>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-300">
                자외선 파장 에너지, COL1A1 서열 손상, DNA 손상도, 콜라겐 감소, 광노화를 한 화면에서 실험하는 교육용 디지털 트윈입니다.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setDark((value) => !value)} className="rounded-full border border-slate-200 bg-white/70 px-4 py-2 text-sm font-semibold text-slate-800 transition hover:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-white">
                {dark ? "라이트모드" : "다크모드"}
              </button>
              <button type="button" onClick={downloadPdf} className="rounded-full bg-slate-950 px-5 py-2 text-sm font-semibold text-white transition hover:bg-sky-700 dark:bg-white dark:text-slate-950">
                {isGenerating ? "PDF 생성 중..." : "나의 피부 노화 연구 보고서 생성"}
              </button>
            </div>
          </header>

          <div ref={reportRef} className="grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)_320px]">
            <aside className="no-print glass h-fit rounded-[2rem] p-5 lg:sticky lg:top-5 lg:max-h-[calc(100vh-2.5rem)] lg:overflow-y-auto lg:overscroll-contain input-scroll">
              <h2 className="text-xl font-semibold">입력 정보</h2>
              <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">생활 습관, UV Index, 파장을 조절해 디지털 트윈 결과를 확인합니다.</p>

              <div className="mt-5 space-y-4">
                <div>
                  <FieldLabel>현재 나이</FieldLabel>
                  <input type="number" min={10} max={90} value={inputs.age} onChange={(event) => update("age", Number(event.target.value))} className="mt-2 w-full rounded-2xl border border-slate-200 bg-white/85 px-4 py-3 text-sm outline-none focus:border-sky-400 dark:border-slate-700 dark:bg-slate-950/70" />
                </div>
                <div>
                  <FieldLabel>성별</FieldLabel>
                  <SelectField value={inputs.gender} onChange={(value) => update("gender", value)} options={["여성", "남성", "기타"] as const} />
                </div>
                <div>
                  <FieldLabel>피부 정보</FieldLabel>
                  <SelectField value={inputs.skinType} onChange={(value) => update("skinType", value)} options={["건성", "중성", "지성"] as const} />
                </div>
                <div>
                  <FieldLabel>일주일 평균 야외활동 시간</FieldLabel>
                  <SelectField value={inputs.outdoor} onChange={(value) => update("outdoor", value)} options={["0~5시간", "5~10시간", "10~20시간", "20시간 이상"] as const} />
                </div>
                <div>
                  <FieldLabel>선크림 사용 빈도</FieldLabel>
                  <SelectField value={inputs.sunscreen} onChange={(value) => update("sunscreen", value)} options={["사용 안함", "가끔 사용", "매일 사용"] as const} />
                </div>
                <div>
                  <FieldLabel>SPF 지수</FieldLabel>
                  <SelectField value={inputs.spf} onChange={(value) => update("spf", value)} options={["없음", "15", "30", "50+"] as const} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <button type="button" onClick={() => update("hat", !inputs.hat)} className={`rounded-2xl border px-3 py-3 text-sm font-semibold transition ${inputs.hat ? "border-sky-300 bg-sky-100 text-sky-900 dark:bg-sky-400/20 dark:text-sky-100" : "border-slate-200 bg-white/70 text-slate-700 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-200"}`}>
                    모자 {inputs.hat ? "착용" : "미착용"}
                  </button>
                  <button type="button" onClick={() => update("smoking", !inputs.smoking)} className={`rounded-2xl border px-3 py-3 text-sm font-semibold transition ${inputs.smoking ? "border-rose-300 bg-rose-100 text-rose-900 dark:bg-rose-400/20 dark:text-rose-100" : "border-slate-200 bg-white/70 text-slate-700 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-200"}`}>
                    흡연 {inputs.smoking ? "예" : "아니오"}
                  </button>
                </div>
                <div>
                  <div className="flex justify-between gap-3">
                    <FieldLabel>평균 수면 시간</FieldLabel>
                    <span className="text-sm font-semibold">{inputs.sleep.toFixed(1)}시간</span>
                  </div>
                  <input type="range" min={3} max={10} step={0.5} value={inputs.sleep} onChange={(event) => update("sleep", Number(event.target.value))} className="range-track mt-3 w-full" />
                </div>
                <div>
                  <FieldLabel>운동 빈도</FieldLabel>
                  <SelectField value={inputs.exercise} onChange={(value) => update("exercise", value)} options={["거의 없음", "주 1~2회", "주 3~4회", "주 5회 이상"] as const} />
                </div>
                <div>
                  <div className="flex justify-between gap-3">
                    <FieldLabel>평균 UV Index</FieldLabel>
                    <span className="text-sm font-semibold">{inputs.uvIndex}</span>
                  </div>
                  <input type="range" min={1} max={11} step={1} value={inputs.uvIndex} onChange={(event) => update("uvIndex", Number(event.target.value))} className="range-track mt-3 w-full" />
                </div>
                <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4 dark:border-sky-300/20 dark:bg-sky-400/10">
                  <div className="flex justify-between gap-3">
                    <FieldLabel>자외선 파장 λ</FieldLabel>
                    <span className="text-sm font-semibold">{inputs.wavelength} nm</span>
                  </div>
                  <input type="range" min={280} max={400} step={1} value={inputs.wavelength} onChange={(event) => update("wavelength", Number(event.target.value))} className="range-track mt-3 w-full" />
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                    <span className="rounded-lg bg-orange-100 px-2 py-1 text-orange-900 dark:bg-orange-400/20 dark:text-orange-100">UVB 280-314</span>
                    <span className="rounded-lg bg-violet-100 px-2 py-1 text-violet-900 dark:bg-violet-400/20 dark:text-violet-100">UVA 315-400</span>
                    <span className="rounded-lg bg-slate-100 px-2 py-1 text-slate-700 dark:bg-slate-800 dark:text-slate-200">{uvBand(inputs.wavelength)}</span>
                  </div>
                </div>
              </div>
            </aside>

            <section className="min-w-0 space-y-6">
              <TwinVisual result={result} wavelength={inputs.wavelength} />

              <div className="rounded-[2rem] border border-amber-200/60 bg-amber-50/85 p-4 text-sm leading-6 text-amber-950 dark:border-amber-300/20 dark:bg-amber-300/10 dark:text-amber-100">
                본 앱은 실제 의료기기가 아닌 교육용 생명과학 시뮬레이터입니다. 결과는 수행평가 발표와 탐구 설명을 위한 추정값입니다.
              </div>

              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <MetricCard title="피부 나이" value={`${result.skinAge}세`} detail={`실제 나이 ${inputs.age}세와 비교한 예상 피부 나이입니다.`} accent="bg-sky-400" onExplain={() => setExplainKey("photoaging")} />
                <MetricCard title="광자 에너지" value={`${result.photonEnergyEv.toFixed(2)} eV`} detail={`E = hc/λ, ${inputs.wavelength} nm 기준입니다.`} accent="bg-violet-400" onExplain={() => setExplainKey("uv")} />
                <MetricCard title="상대 UV 세기" value={result.relativeUvPower.toFixed(1)} detail="UV Index와 파장 에너지를 곱한 교육용 지표입니다." accent="bg-amber-400" onExplain={() => setExplainKey("uv")} />
                <MetricCard title="피부암 위험도" value={result.cancerRisk} detail={result.riskText} accent="bg-rose-400" onExplain={() => setExplainKey("risk")} />
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="glass rounded-[1.5rem] p-5">
                  <Gauge label="DNA 손상도" value={result.dnaDamage} tone="bg-gradient-to-r from-amber-400 to-rose-500" />
                  <button type="button" onClick={() => setExplainKey("dna")} className="mt-5 rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold dark:border-slate-700">
                    왜 이런 결과가 나왔나요?
                  </button>
                </div>
                <div className="glass rounded-[1.5rem] p-5">
                  <Gauge label="콜라겐 잔존율" value={result.collagen} tone="bg-gradient-to-r from-emerald-400 to-sky-400" inverse />
                  <button type="button" onClick={() => setExplainKey("collagen")} className="mt-5 rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold dark:border-slate-700">
                    왜 이런 결과가 나왔나요?
                  </button>
                </div>
              </div>

              <div className="glass rounded-[2rem] p-5">
                <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div>
                    <h2 className="text-xl font-semibold">데이터 시각화</h2>
                    <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">현재, 5년 후, 10년 후, 20년 후의 예측 추세입니다.</p>
                  </div>
                  <button type="button" onClick={() => setCompare((value) => !value)} className="w-fit rounded-full bg-sky-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-sky-700">
                    생활습관 개선
                  </button>
                </div>

                <div className="grid gap-5 xl:grid-cols-3">
                  <div className="h-72 rounded-[1.5rem] bg-white/60 p-4 dark:bg-slate-950/45">
                    <p className="mb-3 text-sm font-semibold">그래프 1. 예상 콜라겐 변화</p>
                    {mounted && (
                      <ResponsiveContainer width="100%" height="86%">
                        <LineChart data={collagenChartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#94a3b855" />
                          <XAxis dataKey="year" tick={{ fontSize: 12 }} />
                          <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                          <Tooltip />
                          <Legend />
                          {compare ? (
                            <>
                              <Line type="monotone" dataKey="current" name="현재" stroke="#f43f5e" strokeWidth={3} dot={{ r: 4 }} />
                              <Line type="monotone" dataKey="improved" name="개선" stroke="#0ea5e9" strokeWidth={3} dot={{ r: 4 }} />
                            </>
                          ) : (
                            <Line type="monotone" dataKey="collagen" name="콜라겐 잔존율" stroke="#0ea5e9" strokeWidth={3} dot={{ r: 4 }} />
                          )}
                        </LineChart>
                      </ResponsiveContainer>
                    )}
                  </div>

                  <div className="h-72 rounded-[1.5rem] bg-white/60 p-4 dark:bg-slate-950/45">
                    <p className="mb-3 text-sm font-semibold">그래프 2. DNA 손상 누적</p>
                    {mounted && (
                      <ResponsiveContainer width="100%" height="86%">
                        <AreaChart data={dnaChartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#94a3b855" />
                          <XAxis dataKey="year" tick={{ fontSize: 12 }} />
                          <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                          <Tooltip />
                          <Legend />
                          {compare ? (
                            <>
                              <Area type="monotone" dataKey="current" name="현재 DNA 손상" stroke="#f43f5e" fill="#fb7185" fillOpacity={0.24} />
                              <Area type="monotone" dataKey="improved" name="개선 DNA 손상" stroke="#0ea5e9" fill="#38bdf8" fillOpacity={0.16} />
                            </>
                          ) : (
                            <Area type="monotone" dataKey="dna" name="DNA 손상도" stroke="#f43f5e" fill="#fb7185" fillOpacity={0.28} />
                          )}
                        </AreaChart>
                      </ResponsiveContainer>
                    )}
                  </div>

                  <div className="h-72 rounded-[1.5rem] bg-white/60 p-4 dark:bg-slate-950/45">
                    <p className="mb-3 text-sm font-semibold">그래프 3. 광노화 진행도</p>
                    {mounted && (
                      <ResponsiveContainer width="100%" height="86%">
                        <BarChart data={photoagingChartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#94a3b855" />
                          <XAxis dataKey="year" tick={{ fontSize: 12 }} />
                          <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                          <Tooltip />
                          <Legend />
                          {compare ? (
                            <>
                              <Bar dataKey="current" name="현재 광노화" fill="#a855f7" radius={[10, 10, 0, 0]} />
                              <Bar dataKey="improved" name="개선 광노화" fill="#10b981" radius={[10, 10, 0, 0]} />
                            </>
                          ) : (
                            <Bar dataKey="photoaging" name="광노화 점수" fill="#a855f7" radius={[10, 10, 0, 0]} />
                          )}
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>

                {compare && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-5 rounded-[1.5rem] border border-emerald-200 bg-emerald-50 p-4 text-sm leading-6 text-emerald-950 dark:border-emerald-300/20 dark:bg-emerald-400/10 dark:text-emerald-100">
                    개선 시뮬레이션은 SPF 50+ 매일 사용, 수면 8시간, 운동 주 3~4회를 가정합니다. 현재 콜라겐 잔존율 {result.collagen.toFixed(1)}%와 개선 시나리오 {improved.collagen.toFixed(1)}%를 비교합니다.
                  </motion.div>
                )}
              </div>

              <div className="glass rounded-[2rem] p-5">
                <h2 className="text-xl font-semibold">나의 피부 노화 연구 결과</h2>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <div className="rounded-[1.5rem] bg-white/60 p-4 dark:bg-slate-950/45">
                    <p className="text-sm font-semibold">입력값</p>
                    <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                      {inputs.age}세, {inputs.gender}, {inputs.skinType}, 야외활동 {inputs.outdoor}, SPF {inputs.spf}, UV Index {inputs.uvIndex}, 파장 {inputs.wavelength} nm
                    </p>
                  </div>
                  <div className="rounded-[1.5rem] bg-white/60 p-4 dark:bg-slate-950/45">
                    <p className="text-sm font-semibold">결론</p>
                    <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                      {uvBand(inputs.wavelength)} 조건에서 광자 에너지는 {result.photonEnergyEv.toFixed(2)} eV입니다. 연구 가정에 따라 COL1A1 서열 양 끝 G와 A가 먼저 분해되고, DNA 손상도는 {Math.round(result.dnaDamage)}%, 콜라겐 잔존율은 {Math.round(result.collagen)}%로 추정됩니다.
                    </p>
                  </div>
                </div>
              </div>
            </section>

            <aside className="space-y-5">
              <div className="glass rounded-[2rem] p-5">
                <h2 className="text-xl font-semibold">생명과학 원리</h2>
                <div className="mt-4 space-y-3">
                  {Object.entries(explanations).map(([key, item]) => (
                    <button key={key} type="button" onClick={() => setExplainKey(key as keyof typeof explanations)} className="w-full rounded-2xl border border-slate-200 bg-white/55 p-4 text-left transition hover:border-sky-300 hover:bg-sky-50 dark:border-slate-700 dark:bg-slate-950/45 dark:hover:bg-sky-950/40">
                      <p className="text-sm font-semibold">{item.title}</p>
                      <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{item.body}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="glass rounded-[2rem] p-5">
                <h2 className="text-xl font-semibold">모델 식</h2>
                <div className="mt-4 space-y-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
                  <p>광자 에너지: E = hc/λ</p>
                  <p>eV 단위 근사: E = 1240 / λ(nm)</p>
                  <p>주간 UV 노출량 = UV Index x 야외활동 시간 x 보호계수 x 피부 민감도 x 파장 에너지 계수</p>
                  <p>콜라겐 잔존율: C = 100 x e^(-kU)</p>
                </div>
              </div>
              <div className="glass rounded-[2rem] p-5">
                <h2 className="text-xl font-semibold">계산식과 과학적 근거</h2>
                <div className="mt-4 space-y-4 text-sm leading-6 text-slate-600 dark:text-slate-300">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">1. 자외선 파장 에너지</p>
                    <p>E = hc/λ를 사용했습니다. h는 플랑크 상수, c는 빛의 속도, λ는 파장입니다. eV 단위로는 E(eV) ≈ 1240/λ(nm)입니다. 파장이 짧을수록 광자 에너지가 커져 결합 파괴 애니메이션과 DNA 손상 점수에 더 크게 반영됩니다.</p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">2. 주간 UV 노출량</p>
                    <p>주간 UV = UV Index × 야외활동 시간 × 선크림 계수 × SPF 계수 × 모자 계수 × 피부 민감도 × 파장 에너지 계수입니다. 선크림 매일 사용, 높은 SPF, 모자 착용은 피부에 도달하는 유효 UV를 낮춥니다.</p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">3. DNA 손상 모델</p>
                    <p>DNA 손상도 = 100 × (1 - e^(-0.018 × 주간 UV)) + 흡연 보정 + 수면 부족 보정 + 짧은 파장 보정입니다. UVB처럼 짧은 파장은 티민 이합체 형성, DNA 복구 부담, 돌연변이 축적 가능성을 높이는 것으로 설명했습니다.</p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">4. COL1A1 결합 파괴 모델</p>
                    <p>3D 모델은 COL1A1 서열 GEAGPQGPRGSEGPQGVRGEPGPPGPA를 입자와 결합으로 표현합니다. 끝단의 G와 A가 손상 시작점이고, UV가 조사되면 손상이 양 끝에서 중앙 방향으로 전파되어 전체 결합이 순차적으로 약해지고 끊어집니다.</p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">5. 콜라겐 잔존율과 광노화</p>
                    <p>콜라겐 잔존율은 C = 100 × e^(-kU)를 사용했습니다. U는 누적 UV 노출량, k는 흡연, 수면, 운동 상태를 반영한 분해 계수입니다. UV는 ROS와 MMP 증가를 통해 콜라겐 합성을 줄이고 분해를 증가시켜 광노화를 유도한다는 원리를 반영했습니다.</p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">6. 생활습관 개선 시나리오</p>
                    <p>개선 버튼은 SPF 50+ 매일 사용, 수면 8시간, 운동 주 3~4회를 가정합니다. 이 값으로 같은 수식을 다시 계산해 콜라겐 변화, DNA 손상 누적, 광노화 진행도 그래프 1, 2, 3에 모두 비교 표시합니다.</p>
                  </div>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {explainKey && (
          <motion.div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setExplainKey(null)}>
            <motion.div className="max-w-xl rounded-[2rem] bg-white p-6 shadow-2xl dark:bg-slate-950" initial={{ scale: 0.92, y: 18 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.92, y: 18 }} onClick={(event) => event.stopPropagation()}>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-sky-600 dark:text-sky-300">왜 이런 결과가 나왔나요?</p>
              <h3 className="mt-3 text-2xl font-semibold text-slate-950 dark:text-white">{explanations[explainKey].title}</h3>
              <p className="mt-4 leading-7 text-slate-600 dark:text-slate-300">{explanations[explainKey].body}</p>
              <button type="button" onClick={() => setExplainKey(null)} className="mt-6 rounded-full bg-slate-950 px-5 py-2 text-sm font-semibold text-white dark:bg-white dark:text-slate-950">
                확인
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
