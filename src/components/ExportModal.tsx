import React, { useEffect, useState } from 'react';
import {
  Download,
  FileCode2,
  Gamepad2,
  Globe,
  Image as ImageIcon,
  RefreshCw,
  X,
} from 'lucide-react';
import type {
  ExportProfileId,
  GltfExportOptions,
  ImageExportOptions,
} from '../types/voxel';
import { createDefaultGltfOptions, type BuiltExportStats } from '../export/gltfExporter';
import { createDefaultImageExportOptions } from '../export/imageExporter';

interface ExportModalProps {
  visible: boolean;
  projectName: string;
  blockCount: number;
  componentCount: number;
  anchorCount: number;
  onClose: () => void;
  onExportMfs: () => void;
  onExportGltf: (
    options: GltfExportOptions,
  ) => Promise<{ stats: BuiltExportStats; byteLength: number }>;
  onPreviewImage: (
    options: ImageExportOptions,
  ) => Promise<{ dataUrl: string; width: number; height: number }>;
  onExportImage: (
    options: ImageExportOptions,
  ) => Promise<{ dataUrl: string; width: number; height: number }>;
}

const RESOLUTION_PRESETS = [
  { label: '512 × 512', w: 512, h: 512 },
  { label: '1024 × 1024', w: 1024, h: 1024 },
  { label: '1920 × 1080', w: 1920, h: 1080 },
] as const;

export const ExportModal: React.FC<ExportModalProps> = ({
  visible,
  projectName,
  blockCount,
  componentCount,
  anchorCount,
  onClose,
  onExportMfs,
  onExportGltf,
  onPreviewImage,
  onExportImage,
}) => {
  const [profile, setProfile] = useState<ExportProfileId>('game');
  const [gameOpts, setGameOpts] = useState<GltfExportOptions>(() =>
    createDefaultGltfOptions('game'),
  );
  const [webOpts, setWebOpts] = useState<GltfExportOptions>(() =>
    createDefaultGltfOptions('web'),
  );
  const [imgOpts, setImgOpts] = useState<ImageExportOptions>(() =>
    createDefaultImageExportOptions(),
  );

  const [busy, setBusy] = useState(false);
  const [lastExportInfo, setLastExportInfo] = useState<string | null>(null);
  const [exportErr, setExportErr] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) {
      setLastExportInfo(null);
      setExportErr(null);
    }
  }, [visible]);

  if (!visible) return null;

  const activeGltfOpts = profile === 'web' ? webOpts : gameOpts;
  const setActiveGltfOpts = (next: GltfExportOptions) => {
    if (profile === 'web') setWebOpts(next);
    else setGameOpts(next);
  };

  const handleExport3d = async () => {
    setBusy(true);
    setExportErr(null);
    setLastExportInfo(null);
    try {
      const res = await onExportGltf(activeGltfOpts);
      const kb = (res.byteLength / 1024).toFixed(1);
      const optNote =
        res.stats.optimizedBlocksAfter < res.stats.optimizedBlocksBefore
          ? ` · Blocos otimizados: ${res.stats.optimizedBlocksBefore} → ${res.stats.optimizedBlocksAfter}`
          : '';
      setLastExportInfo(
        `Exportado (${kb} KB · ${res.stats.meshCount} malhas · ${res.stats.jointCount} juntas · ${res.stats.anchorCount} conexões${optNote})`,
      );
    } catch (err) {
      setExportErr((err as Error).message || 'Erro ao exportar modelo 3D.');
    } finally {
      setBusy(false);
    }
  };

  const handleRenderPreview = async () => {
    setBusy(true);
    setExportErr(null);
    try {
      const res = await onPreviewImage({
        ...imgOpts,
        width: Math.min(imgOpts.width, 1024),
        height: Math.min(imgOpts.height, 1024),
      });
      setPreviewUrl(res.dataUrl);
    } catch (err) {
      setExportErr((err as Error).message || 'Erro ao gerar pré-visualização.');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadImage = async () => {
    setBusy(true);
    setExportErr(null);
    setLastExportInfo(null);
    try {
      const res = await onExportImage(imgOpts);
      setPreviewUrl(res.dataUrl);
      setLastExportInfo(
        `Imagem ${imgOpts.format.toUpperCase()} gerada (${res.width}×${res.height}px).`,
      );
    } catch (err) {
      setExportErr((err as Error).message || 'Erro ao exportar imagem.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-2xl bg-[#161a23] border border-[#2a3242] rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#252c3b] shrink-0">
          <div>
            <h2 id="export-modal-title" className="text-sm font-semibold text-slate-100">
              Exportação Multiplataforma — {projectName || 'Ativo'}
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {blockCount} blocos · {componentCount} articulações/partes · {anchorCount}{' '}
              pontos de conexão
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-[#232938]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Profile Tabs */}
        <div className="grid grid-cols-3 border-b border-[#252c3b] bg-[#12161e] shrink-0">
          {(
            [
              {
                id: 'game',
                label: 'Game Asset',
                sub: 'Engines, Pivôs & Rig',
                icon: <Gamepad2 className="w-4 h-4" />,
              },
              {
                id: 'web',
                label: 'Web Asset',
                sub: 'Three.js / R3F / WebGL',
                icon: <Globe className="w-4 h-4" />,
              },
              {
                id: 'visual',
                label: 'Visual Asset',
                sub: 'PNG / WebP / Turntable',
                icon: <ImageIcon className="w-4 h-4" />,
              },
            ] as const
          ).map((tab) => {
            const active = profile === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`export-tab-${tab.id}`}
                onClick={() => {
                  setProfile(tab.id);
                  setLastExportInfo(null);
                  setExportErr(null);
                }}
                className={`px-3 py-2.5 border-b-2 text-left flex items-center gap-2 transition-colors ${
                  active
                    ? 'border-amber-500 bg-[#161a23] text-amber-300'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.icon}
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{tab.label}</div>
                  <div className="text-[10px] text-slate-400 truncate">{tab.sub}</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-4 flex flex-col gap-4 overflow-y-auto">
          {(profile === 'game' || profile === 'web') && (
            <>
              <div className="bg-[#11151d] border border-[#252d3d] rounded p-3 text-[11px] text-slate-300 leading-relaxed">
                {profile === 'game' ? (
                  <>
                    <strong className="text-slate-100">Perfil Game Asset:</strong>{' '}
                    Exporta hierarquia completa de nós, pivôs independentes, limites de
                    articulação (<code className="text-amber-300">mythforgeJoint</code>) e
                    sockets de conexão (<code className="text-sky-300">Socket_*</code>) no
                    padrão glTF 2.0 / GLB, preservando o projeto editável intacto.
                  </>
                ) : (
                  <>
                    <strong className="text-slate-100">Perfil Web Asset:</strong>{' '}
                    Gera <code className="text-amber-300">.glb</code> /{' '}
                    <code className="text-amber-300">.gltf</code> compacto com fusão sem
                    perdas em cópia temporária para carregamento rápido em sites, Three.js,
                    React Three Fiber, WebGL e WebGPU.
                  </>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="gltf-format-select"
                    className="text-[11px] font-medium text-slate-400"
                  >
                    Formato de Saída
                  </label>
                  <select
                    id="gltf-format-select"
                    value={activeGltfOpts.format}
                    onChange={(e) =>
                      setActiveGltfOpts({
                        ...activeGltfOpts,
                        format: e.target.value as 'glb' | 'gltf',
                      })
                    }
                    className="bg-[#1a1f29] border border-[#2a3242] rounded px-2.5 py-1.5 text-xs text-slate-100"
                  >
                    <option value="glb">GLB Binário (.glb — Recomendado)</option>
                    <option value="gltf">glTF JSON (.gltf)</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="gltf-scale-input"
                    className="text-[11px] font-medium text-slate-400"
                  >
                    Escala (m / unidade voxel)
                  </label>
                  <input
                    id="gltf-scale-input"
                    type="number"
                    step={0.01}
                    min={0.001}
                    max={10}
                    value={activeGltfOpts.scale}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val) && val > 0) {
                        setActiveGltfOpts({ ...activeGltfOpts, scale: val });
                      }
                    }}
                    className="bg-[#1a1f29] border border-[#2a3242] rounded px-2.5 py-1.5 text-xs font-mono-tabular text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 bg-[#1a1f29] border border-[#283040] rounded p-3">
                <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeGltfOpts.includeJoints}
                    onChange={(e) =>
                      setActiveGltfOpts({
                        ...activeGltfOpts,
                        includeJoints: e.target.checked,
                      })
                    }
                    className="accent-amber-500"
                  />
                  <span>Incluir juntas e pivôs</span>
                </label>

                <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeGltfOpts.includeConnectionPoints}
                    onChange={(e) =>
                      setActiveGltfOpts({
                        ...activeGltfOpts,
                        includeConnectionPoints: e.target.checked,
                      })
                    }
                    className="accent-amber-500"
                  />
                  <span>Incluir pontos de conexão</span>
                </label>

                <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeGltfOpts.optimizeGeometry}
                    onChange={(e) =>
                      setActiveGltfOpts({
                        ...activeGltfOpts,
                        optimizeGeometry: e.target.checked,
                      })
                    }
                    className="accent-amber-500"
                  />
                  <span>Otimizar geometria (cópia temporária)</span>
                </label>

                <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeGltfOpts.includePose}
                    onChange={(e) =>
                      setActiveGltfOpts({
                        ...activeGltfOpts,
                        includePose: e.target.checked,
                      })
                    }
                    className="accent-amber-500"
                  />
                  <span>Aplicar pose atual do teste</span>
                </label>
              </div>
            </>
          )}

          {profile === 'visual' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex flex-col gap-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="img-format-select"
                      className="text-[11px] text-slate-400"
                    >
                      Formato
                    </label>
                    <select
                      id="img-format-select"
                      value={imgOpts.format}
                      onChange={(e) =>
                        setImgOpts({
                          ...imgOpts,
                          format: e.target.value as 'png' | 'webp',
                        })
                      }
                      className="bg-[#1a1f29] border border-[#2a3242] rounded px-2 py-1.5 text-xs text-slate-100"
                    >
                      <option value="png">PNG</option>
                      <option value="webp">WebP</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="img-mode-select"
                      className="text-[11px] text-slate-400"
                    >
                      Modo
                    </label>
                    <select
                      id="img-mode-select"
                      value={imgOpts.mode}
                      onChange={(e) =>
                        setImgOpts({
                          ...imgOpts,
                          mode: e.target.value as 'single' | 'spritesheet',
                        })
                      }
                      className="bg-[#1a1f29] border border-[#2a3242] rounded px-2 py-1.5 text-xs text-slate-100"
                    >
                      <option value="single">Render Único</option>
                      <option value="spritesheet">Turntable (Spritesheet)</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="text-[11px] text-slate-400">Resolução</span>
                  <div className="grid grid-cols-3 gap-1">
                    {RESOLUTION_PRESETS.map((res) => {
                      const active = imgOpts.width === res.w && imgOpts.height === res.h;
                      return (
                        <button
                          key={res.label}
                          type="button"
                          onClick={() =>
                            setImgOpts({ ...imgOpts, width: res.w, height: res.h })
                          }
                          className={`px-2 py-1 rounded text-[11px] font-mono-tabular border ${
                            active
                              ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                              : 'bg-[#1a1f29] border-[#283040] text-slate-300'
                          }`}
                        >
                          {res.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="img-angle-select"
                      className="text-[11px] text-slate-400"
                    >
                      Ângulo da Câmera
                    </label>
                    <select
                      id="img-angle-select"
                      value={imgOpts.cameraAngle}
                      onChange={(e) =>
                        setImgOpts({
                          ...imgOpts,
                          cameraAngle: e.target.value as ImageExportOptions['cameraAngle'],
                        })
                      }
                      disabled={imgOpts.mode === 'spritesheet'}
                      className="bg-[#1a1f29] border border-[#2a3242] rounded px-2 py-1.5 text-xs text-slate-100 disabled:opacity-45"
                    >
                      <option value="iso">Isométrico (3/4)</option>
                      <option value="front">Frontal</option>
                      <option value="right">Lateral</option>
                      <option value="top">Topo</option>
                    </select>
                  </div>

                  {imgOpts.mode === 'spritesheet' && (
                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor="img-frames-input"
                        className="text-[11px] text-slate-400"
                      >
                        Quadros (360°)
                      </label>
                      <input
                        id="img-frames-input"
                        type="number"
                        min={4}
                        max={16}
                        value={imgOpts.spritesheetFrames}
                        onChange={(e) =>
                          setImgOpts({
                            ...imgOpts,
                            spritesheetFrames: Math.max(
                              4,
                              Math.min(16, Number(e.target.value) || 8),
                            ),
                          })
                        }
                        className="bg-[#1a1f29] border border-[#2a3242] rounded px-2 py-1.5 text-xs font-mono-tabular text-slate-100"
                      />
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 bg-[#1a1f29] border border-[#283040] rounded px-2.5 py-2">
                  <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={imgOpts.transparentBackground}
                      onChange={(e) =>
                        setImgOpts({
                          ...imgOpts,
                          transparentBackground: e.target.checked,
                        })
                      }
                      className="accent-amber-500"
                    />
                    <span>Fundo transparente</span>
                  </label>

                  {!imgOpts.transparentBackground && (
                    <input
                      type="color"
                      aria-label="Cor de fundo do render"
                      value={imgOpts.backgroundColor}
                      onChange={(e) =>
                        setImgOpts({ ...imgOpts, backgroundColor: e.target.value })
                      }
                      className="w-7 h-6 bg-transparent border border-[#354055] rounded cursor-pointer"
                    />
                  )}
                </div>
              </div>

              {/* Preview Box */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-400">Pré-visualização</span>
                  <button
                    type="button"
                    disabled={busy || blockCount === 0}
                    onClick={handleRenderPreview}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-[#222938] hover:bg-[#2d364a] text-slate-200 disabled:opacity-40"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Gerar Prévia</span>
                  </button>
                </div>
                <div
                  className="h-44 rounded border border-[#283040] flex items-center justify-center overflow-hidden"
                  style={{
                    backgroundImage:
                      'linear-gradient(45deg, #161b24 25%, transparent 25%), linear-gradient(-45deg, #161b24 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #161b24 75%), linear-gradient(-45deg, transparent 75%, #161b24 75%)',
                    backgroundSize: '16px 16px',
                    backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                    backgroundColor: '#10141c',
                  }}
                >
                  {previewUrl ? (
                    <img
                      src={previewUrl}
                      alt="Prévia do Visual Asset"
                      className="max-w-full max-h-full object-contain"
                    />
                  ) : (
                    <span className="text-[11px] text-slate-500 px-4 text-center">
                      Clique em "Gerar Prévia" ou exporte diretamente em PNG/WebP.
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {exportErr && (
            <p role="alert" className="text-xs text-red-400">
              {exportErr}
            </p>
          )}
          {lastExportInfo && (
            <p role="status" className="text-xs text-emerald-400">
              {lastExportInfo}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-[#252c3b] bg-[#131720] shrink-0">
          <button
            type="button"
            onClick={onExportMfs}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium text-slate-200 bg-[#1c222e] hover:bg-[#252c3b] border border-[#2c3446]"
          >
            <FileCode2 className="w-3.5 h-3.5 text-amber-400" />
            <span>Salvar Projeto (.mfs)</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded text-xs font-medium text-slate-300 bg-[#1c222e] hover:bg-[#252c3b] border border-[#2c3446]"
            >
              Fechar
            </button>
            {profile === 'visual' ? (
              <button
                type="button"
                disabled={busy || blockCount === 0}
                data-testid="confirm-export-visual-btn"
                onClick={handleDownloadImage}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded text-xs font-semibold text-[#11141a] bg-amber-500 hover:bg-amber-400 disabled:opacity-40"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {busy
                    ? 'Renderizando...'
                    : `Exportar ${imgOpts.format.toUpperCase()}`}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={busy || blockCount === 0}
                data-testid="confirm-export-gltf-btn"
                onClick={handleExport3d}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded text-xs font-semibold text-[#11141a] bg-amber-500 hover:bg-amber-400 disabled:opacity-40"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {busy
                    ? 'Exportando...'
                    : `Exportar .${activeGltfOpts.format}`}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
