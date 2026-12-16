import React from 'react';
import type { FreeLearningConcept, TutorialStepDefinition } from '../tutorial/types';

type IllustrationKey =
  | TutorialStepDefinition['illustrationId']
  | FreeLearningConcept['illustrationId'];

interface StepIllustrationProps {
  kind: IllustrationKey;
  compact?: boolean;
}

export const StepIllustration: React.FC<StepIllustrationProps> = ({
  kind,
  compact = false,
}) => {
  const heightClass = compact ? 'h-24' : 'h-28';

  return (
    <div
      className={`w-full ${heightClass} rounded border border-[#252d3e] bg-[#0e1118] flex items-center justify-center overflow-hidden px-2`}
      aria-hidden="true"
    >
      {kind === 'create_humanoid' && (
        <svg viewBox="0 0 280 96" className="w-full h-full">
          <rect x="10" y="16" width="66" height="24" rx="4" fill="#1c222e" stroke="#f59e0b" strokeWidth="1.4" />
          <text x="43" y="31" textAnchor="middle" fill="#fbbf24" fontSize="10" fontWeight="600">
            Novo
          </text>
          <path d="M82 28 L104 28" stroke="#64748b" strokeWidth="1.5" strokeDasharray="3 2" />
          <polygon points="104,24 111,28 104,32" fill="#94a3b8" />
          <rect x="114" y="12" width="84" height="32" rx="4" fill="#171d28" stroke="#38bdf8" strokeWidth="1.3" />
          <text x="156" y="26" textAnchor="middle" fill="#7dd3fc" fontSize="9" fontWeight="600">
            Entity Studio
          </text>
          <text x="156" y="38" textAnchor="middle" fill="#cbd5e1" fontSize="8">
            Humanoid (Pose T)
          </text>
          <path d="M203 28 L220 28" stroke="#64748b" strokeWidth="1.5" />
          <polygon points="220,24 227,28 220,32" fill="#94a3b8" />
          {/* Mini Humanoid T-Pose */}
          <g transform="translate(230, 8)">
            <rect x="16" y="2" width="10" height="10" rx="2" fill="#cbd5e1" />
            <rect x="13" y="15" width="16" height="22" rx="2" fill="#94a3b8" />
            <rect x="0" y="15" width="12" height="5" rx="2" fill="#cbd5e1" />
            <rect x="30" y="15" width="12" height="5" rx="2" fill="#cbd5e1" />
            <rect x="13" y="39" width="7" height="24" rx="2" fill="#94a3b8" />
            <rect x="22" y="39" width="7" height="24" rx="2" fill="#94a3b8" />
            <circle cx="21" cy="14" r="2" fill="#38bdf8" />
            <circle cx="13" cy="17" r="2" fill="#38bdf8" />
            <circle cx="29" cy="17" r="2" fill="#38bdf8" />
          </g>
          <text x="10" y="76" fill="#94a3b8" fontSize="8.5">
            Cria o manequim 3D articulado pronto para receber blocos voxel
          </text>
        </svg>
      )}

      {(kind === 'skeleton_anatomy' || kind === 'joint_concept') && (
        <svg viewBox="0 0 280 96" className="w-full h-full">
          {/* Silhouette T-Pose */}
          <g transform="translate(115, 6)">
            <rect x="19" y="2" width="12" height="12" rx="2" fill="#cbd5e1" />
            <rect x="22" y="14" width="6" height="4" fill="#64748b" />
            <rect x="14" y="18" width="22" height="22" rx="2" fill="#94a3b8" />
            <rect x="15" y="41" width="20" height="7" rx="1.5" fill="#64748b" />
            <rect x="-4" y="18" width="17" height="5.5" rx="2" fill="#cbd5e1" />
            <rect x="-15" y="18.5" width="10" height="5" rx="2" fill="#e2e8f0" />
            <rect x="37" y="18" width="17" height="5.5" rx="2" fill="#cbd5e1" />
            <rect x="55" y="18.5" width="10" height="5" rx="2" fill="#e2e8f0" />
            <rect x="15" y="50" width="8" height="28" rx="2" fill="#94a3b8" />
            <rect x="27" y="50" width="8" height="28" rx="2" fill="#94a3b8" />
            <rect x="14" y="79" width="10" height="5" rx="1.5" fill="#64748b" />
            <rect x="26" y="79" width="10" height="5" rx="1.5" fill="#64748b" />
            {/* Joints */}
            <circle cx="13" cy="20.5" r="2.6" fill="#38bdf8" />
            <circle cx="37" cy="20.5" r="2.6" fill="#38bdf8" />
            <circle cx="-4" cy="21" r="2.3" fill="#38bdf8" />
            <circle cx="54" cy="21" r="2.3" fill="#38bdf8" />
            <circle cx="19" cy="64" r="2.3" fill="#38bdf8" />
            <circle cx="31" cy="64" r="2.3" fill="#38bdf8" />
          </g>
          {/* Labels */}
          <text x="12" y="16" fill="#cbd5e1" fontSize="8">Cabeça · Pescoço</text>
          <line x1="90" y1="14" x2="131" y2="14" stroke="#475569" strokeWidth="1" />
          <text x="12" y="34" fill="#7dd3fc" fontSize="8">Ombro · Braço · Mão</text>
          <line x1="94" y1="31" x2="112" y2="27" stroke="#38bdf8" strokeWidth="1" />
          <text x="12" y="64" fill="#cbd5e1" fontSize="8">Coxa · Canela · Pé</text>
          <line x1="90" y1="62" x2="128" y2="66" stroke="#475569" strokeWidth="1" />
          <text x="196" y="42" fill="#fbbf24" fontSize="8">Tronco · Pelve</text>
          <line x1="166" y1="38" x2="193" y2="39" stroke="#f59e0b" strokeWidth="1" />
          <text x="196" y="78" fill="#38bdf8" fontSize="8">Esferas = Juntas</text>
        </svg>
      )}

      {(kind === 'select_part' || kind === 'part_selection') && (
        <svg viewBox="0 0 280 96" className="w-full h-full">
          <g transform="translate(36, 12)">
            <rect x="24" y="0" width="12" height="12" rx="2" fill="#475569" />
            <rect x="20" y="14" width="20" height="24" rx="2" fill="#475569" />
            {/* Highlighted forearm */}
            <rect x="0" y="15" width="19" height="6" rx="2" fill="#f59e0b" stroke="#fde68a" strokeWidth="1.2" />
            <rect x="41" y="15" width="19" height="6" rx="2" fill="#475569" />
            <rect x="21" y="40" width="8" height="26" rx="2" fill="#475569" />
            <rect x="31" y="40" width="8" height="26" rx="2" fill="#475569" />
          </g>
          <path d="M56 31 L114 31" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="3 2" />
          <rect x="118" y="14" width="148" height="68" rx="4" fill="#171d28" stroke="#2d374a" strokeWidth="1.2" />
          <text x="130" y="33" fill="#fbbf24" fontSize="10" fontWeight="600">
            Parte ativa: Antebraço direito
          </text>
          <text x="130" y="50" fill="#cbd5e1" fontSize="8.5">
            • Clique no segmento 3D (S)
          </text>
          <text x="130" y="64" fill="#cbd5e1" fontSize="8.5">
            • Ou escolha no painel Partes
          </text>
        </svg>
      )}

      {(kind === 'build_voxels' || kind === 'voxel_vs_block') && (
        <svg viewBox="0 0 280 96" className="w-full h-full">
          {/* 1x1x1 Unit Cube */}
          <g transform="translate(24, 24)">
            <polygon points="18,4 34,12 18,20 2,12" fill="#fbbf24" stroke="#78350f" strokeWidth="1" />
            <polygon points="2,12 18,20 18,38 2,30" fill="#d97706" stroke="#78350f" strokeWidth="1" />
            <polygon points="34,12 18,20 18,38 34,30" fill="#b45309" stroke="#78350f" strokeWidth="1" />
            <text x="18" y="54" textAnchor="middle" fill="#cbd5e1" fontSize="9">
              1×1×1 (0,8 cm)
            </text>
          </g>
          <text x="95" y="48" fill="#64748b" fontSize="13" fontWeight="700">vs</text>
          {/* Rectangular Variable Block 2x2x4 */}
          <g transform="translate(135, 16)">
            <polygon points="48,4 92,16 48,28 4,16" fill="#38bdf8" stroke="#0c4a6e" strokeWidth="1" />
            <polygon points="4,16 48,28 48,54 4,42" fill="#0284c7" stroke="#0c4a6e" strokeWidth="1" />
            <polygon points="92,16 48,28 48,54 92,42" fill="#0369a1" stroke="#0c4a6e" strokeWidth="1" />
            <text x="48" y="68" textAnchor="middle" fill="#7dd3fc" fontSize="9">
              Bloco Retangular L×A×P
            </text>
          </g>
        </svg>
      )}

      {(kind === 'hide_show_parts' || kind === 'visibility_concept') && (
        <svg viewBox="0 0 280 96" className="w-full h-full">
          <rect x="18" y="16" width="110" height="64" rx="4" fill="#171d28" stroke="#2d374a" />
          <text x="30" y="34" fill="#94a3b8" fontSize="9">Tronco</text>
          <text x="86" y="34" fill="#64748b" fontSize="8">Oculta</text>
          <line x1="28" y1="42" x2="118" y2="42" stroke="#252c3b" />
          <text x="30" y="58" fill="#fbbf24" fontSize="9" fontWeight="600">Antebraço dir.</text>
          <text x="96" y="58" fill="#34d399" fontSize="8">Visível</text>
          <path d="M138 48 L160 48" stroke="#64748b" strokeWidth="1.5" />
          <polygon points="160,44 167,48 160,52" fill="#94a3b8" />
          {/* Ghost chest + solid arm */}
          <g transform="translate(182, 16)">
            <rect x="22" y="8" width="24" height="32" rx="2" fill="none" stroke="#475569" strokeDasharray="3 2" strokeWidth="1.3" />
            <rect x="0" y="10" width="20" height="8" rx="2" fill="#fbbf24" />
            <text x="34" y="56" textAnchor="middle" fill="#94a3b8" fontSize="8.5">
              Geometria preservada
            </text>
          </g>
        </svg>
      )}

      {(kind === 'multi_part' || kind === 'symmetry_concept') && (
        <svg viewBox="0 0 280 96" className="w-full h-full">
          <line x1="140" y1="8" x2="140" y2="84" stroke="#f59e0b" strokeDasharray="4 3" strokeWidth="1.2" />
          <text x="140" y="92" textAnchor="middle" fill="#fbbf24" fontSize="8">Eixo X</text>
          <rect x="92" y="24" width="28" height="28" rx="3" fill="#38bdf8" opacity="0.85" />
          <rect x="160" y="24" width="28" height="28" rx="3" fill="#38bdf8" opacity="0.45" stroke="#38bdf8" strokeDasharray="2 2" />
          <text x="48" y="38" textAnchor="middle" fill="#cbd5e1" fontSize="8.5">Cabeça</text>
          <text x="48" y="52" textAnchor="middle" fill="#cbd5e1" fontSize="8.5">Tronco</text>
          <text x="232" y="38" textAnchor="middle" fill="#cbd5e1" fontSize="8.5">Espelhado</text>
          <text x="232" y="52" textAnchor="middle" fill="#94a3b8" fontSize="8">(Simetria M)</text>
        </svg>
      )}

      {kind === 'paint_materials' && (
        <svg viewBox="0 0 280 96" className="w-full h-full">
          <circle cx="52" cy="42" r="20" fill="#94a3b8" stroke="#e2e8f0" strokeWidth="1.4" />
          <ellipse cx="46" cy="34" rx="7" ry="4" fill="#ffffff" opacity="0.45" />
          <text x="52" y="76" textAnchor="middle" fill="#cbd5e1" fontSize="8.5">Aço Forjado</text>
          <circle cx="132" cy="42" r="20" fill="#b45309" stroke="#f59e0b" strokeWidth="1.4" />
          <text x="132" y="76" textAnchor="middle" fill="#cbd5e1" fontSize="8.5">Couro / Madeira</text>
          <circle cx="212" cy="42" r="20" fill="#0284c7" stroke="#38bdf8" strokeWidth="1.4" opacity="0.85" />
          <text x="212" y="76" textAnchor="middle" fill="#7dd3fc" fontSize="8.5">Cristal / Emissão</text>
        </svg>
      )}

      {kind === 'assemble_view' && (
        <svg viewBox="0 0 280 96" className="w-full h-full">
          <rect x="20" y="14" width="240" height="68" rx="4" fill="none" stroke="#38bdf8" strokeDasharray="4 3" strokeWidth="1.2" />
          <path d="M20 26 L20 14 L32 14 M248 14 L260 14 L260 26 M20 70 L20 82 L32 82 M248 82 L260 82 L260 70" stroke="#fbbf24" strokeWidth="2" fill="none" />
          <g transform="translate(120, 18)">
            <rect x="14" y="2" width="12" height="10" rx="2" fill="#fbbf24" />
            <rect x="10" y="14" width="20" height="18" rx="2" fill="#cbd5e1" />
            <rect x="0" y="14" width="9" height="14" rx="2" fill="#38bdf8" />
            <rect x="31" y="14" width="9" height="14" rx="2" fill="#38bdf8" />
            <rect x="11" y="34" width="8" height="20" rx="2" fill="#94a3b8" />
            <rect x="21" y="34" width="8" height="20" rx="2" fill="#94a3b8" />
          </g>
          <text x="140" y="92" textAnchor="middle" fill="#94a3b8" fontSize="8.5">
            Enquadrar (F) mostra o personagem completo
          </text>
        </svg>
      )}

      {(kind === 'test_joints' || kind === 'pivot_concept') && (
        <svg viewBox="0 0 280 96" className="w-full h-full">
          <rect x="44" y="38" width="44" height="12" rx="3" fill="#94a3b8" />
          <circle cx="88" cy="44" r="6" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1.4" />
          {/* Neutral ghost forearm */}
          <rect x="94" y="39" width="40" height="10" rx="2" fill="#475569" opacity="0.45" />
          {/* Rotated forearm */}
          <g transform="translate(88, 44) rotate(-42)">
            <rect x="6" y="-5" width="42" height="10" rx="2" fill="#fbbf24" />
          </g>
          <path d="M126 42 A34 34 0 0 0 112 16" stroke="#38bdf8" strokeWidth="1.5" fill="none" strokeDasharray="3 2" />
          <text x="172" y="34" fill="#fbbf24" fontSize="9.5" fontWeight="600">
            Pivô na articulação
          </text>
          <text x="172" y="50" fill="#cbd5e1" fontSize="8.5">
            Inclinar · Girar · Lateral
          </text>
          <text x="172" y="64" fill="#7dd3fc" fontSize="8.5">
            Restaurar Pose zera tudo
          </text>
        </svg>
      )}

      {kind === 'save_mfs' && (
        <svg viewBox="0 0 280 96" className="w-full h-full">
          <rect x="20" y="16" width="84" height="62" rx="5" fill="#1b202c" stroke="#f59e0b" strokeWidth="1.5" />
          <text x="62" y="42" textAnchor="middle" fill="#fbbf24" fontSize="14" fontWeight="700">
            .mfs
          </text>
          <text x="62" y="58" textAnchor="middle" fill="#cbd5e1" fontSize="8">
            Projeto Completo
          </text>
          <path d="M112 47 L132 47" stroke="#64748b" strokeWidth="1.5" />
          <text x="142" y="28" fill="#cbd5e1" fontSize="8.5">✓ Voxels + dimensões L×A×P</text>
          <text x="142" y="43" fill="#cbd5e1" fontSize="8.5">✓ Materiais PBR e cores</text>
          <text x="142" y="58" fill="#cbd5e1" fontSize="8.5">✓ Partes independentes</text>
          <text x="142" y="73" fill="#7dd3fc" fontSize="8.5">✓ Hierarquia, juntas e pivôs</text>
        </svg>
      )}
    </div>
  );
};
