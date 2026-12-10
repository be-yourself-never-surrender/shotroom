import React, { useState } from 'react';
import {
  Camera,
  Lock,
  MapPin,
  Mic,
  Package,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import type {
  AspectRatio,
  BibleCharacter,
  BibleLocation,
  BibleProp,
  CharacterSheetLayout,
  ContinuityBibleData,
  Locale,
  LutPreset,
} from '../types/studio';
import { CHARACTER_SHEET_LAYOUT_META } from '../lib/aiProviders';
import { ASPECT_RATIO_DIMENSIONS, LUT_PRESET_INFO } from '../lib/continuityEngine';
import { renderCharacterSheet, renderEntityBoard } from '../lib/demoRenderer';
import { t } from '../lib/i18n';

type BibleSubTab = 'characters' | 'props' | 'locations' | 'look';

interface ContinuityBibleProps {
  bible: ContinuityBibleData;
  onChange: (next: ContinuityBibleData) => void;
  locale: Locale;
}

export const ContinuityBible: React.FC<ContinuityBibleProps> = ({
  bible,
  onChange,
  locale,
}) => {
  const [subTab, setSubTab] = useState<BibleSubTab>('characters');

  const readFileAsDataUrl = (file: File, cb: (url: string) => void) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') cb(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const addCharacter = () => {
    const idx = bible.characters.length + 1;
    const seed = Math.floor(100000 + Math.random() * 899999);
    const ch: BibleCharacter = {
      id: `char-${Date.now()}`,
      handle: `@character${idx}`,
      name: `Character ${idx}`,
      role: 'Supporting',
      visualDna: 'Naturalistic facial features, grounded live-action realism',
      wardrobe: 'Signature tailored coat, consistent muted tones',
      distinguishingMarks: 'Consistent hair silhouette across every camera angle',
      colorTokens: ['#3B5249', '#C89B3C', '#D4A688'],
      lockedSeed: seed,
      canvasPos: { x: 40 + bible.characters.length * 238, y: 36 },
      voiceProfile: {
        providerVoiceId: 'EXAVITQu4vr4xnSDxMaL',
        tone: 'Calm, authentic cinematic delivery',
        pitch: 1.0,
        rate: 0.96,
      },
    };
    ch.referenceImageUrl = renderCharacterSheet(ch);
    onChange({ ...bible, characters: [...bible.characters, ch] });
  };

  const updateCharacter = (id: string, patch: Partial<BibleCharacter>) => {
    onChange({
      ...bible,
      characters: bible.characters.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    });
  };

  const addProp = () => {
    const idx = bible.props.length + 1;
    const seed = Math.floor(100000 + Math.random() * 899999);
    const pr: BibleProp = {
      id: `prop-${Date.now()}`,
      handle: `#prop${idx}`,
      name: `Hero Prop ${idx}`,
      description: 'Key narrative object maintaining identical scale and weathering',
      material: 'Brushed metal and matte leather',
      lockedSeed: seed,
      referenceImageUrl: renderEntityBoard('prop', `#prop${idx}`, ['#0E141C', '#1D2936', '#E5A93B'], seed),
      canvasPos: { x: 516 + bible.props.length * 238, y: 36 },
    };
    onChange({ ...bible, props: [...bible.props, pr] });
  };

  const addLocation = () => {
    const idx = bible.locations.length + 1;
    const seed = Math.floor(100000 + Math.random() * 899999);
    const loc: BibleLocation = {
      id: `loc-${Date.now()}`,
      handle: `@location${idx}`,
      name: `INT. NEW SET ${idx} - NIGHT`,
      description: 'Consistent architectural space, practical lamps, grounded production design',
      lighting: 'Motivated warm key light with deep ambient shadows',
      atmosphere: 'Clean cinematic depth',
      palette: ['#0B1520', '#163042', '#E5A93B', '#4EC4DB'],
      lockedSeed: seed,
      referenceImageUrl: renderEntityBoard('location', `@location${idx}`, ['#0B1520', '#163042', '#E5A93B'], seed),
      canvasPos: { x: 754 + bible.locations.length * 238, y: 36 },
    };
    onChange({ ...bible, locations: [...bible.locations, loc] });
  };

  const subTabs: { id: BibleSubTab; label: string; count?: number; icon: React.ReactNode }[] = [
    { id: 'characters', label: t(locale, 'characters'), count: bible.characters.length, icon: <User className="w-3.5 h-3.5" /> },
    { id: 'props', label: t(locale, 'props'), count: bible.props.length, icon: <Package className="w-3.5 h-3.5" /> },
    { id: 'locations', label: t(locale, 'locations'), count: bible.locations.length, icon: <MapPin className="w-3.5 h-3.5" /> },
    { id: 'look', label: t(locale, 'lookBible'), icon: <Camera className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="flex-1 min-h-0 sr-workspace-shell flex flex-col overflow-hidden">
      {/* Subheader */}
      <div className="h-12 shrink-0 px-6 sr-workspace-header flex items-center justify-between gap-4">
        <div className="flex items-center sr-segmented p-1 rounded-lg gap-0.5">
          {subTabs.map((item) => {
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setSubTab(item.id)}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-[12px] font-medium transition-colors ${
                  active
                    ? 'sr-segmented-active'
                    : 'text-[#868E9D] hover:text-[#DCE1EA]'
                }`}
              >
                <span className={active ? 'text-[#E5A93B]' : ''}>{item.icon}</span>
                <span>{item.label}</span>
                {item.count !== undefined && (
                  <span className="sr-tabular text-[10px] px-1.5 py-0.2 rounded bg-black/45 text-[#9BA3B0]">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {subTab === 'characters' && (
            <button
              onClick={addCharacter}
              className="sr-btn-primary flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Character
            </button>
          )}
          {subTab === 'props' && (
            <button
              onClick={addProp}
              className="sr-btn-primary flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Prop / Object
            </button>
          )}
          {subTab === 'locations' && (
            <button
              onClick={addLocation}
              className="sr-btn-primary flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Location / Set
            </button>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-6xl mx-auto">
          {/* CHARACTERS */}
          {subTab === 'characters' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {bible.characters.map((ch) => (
                <div
                  key={ch.id}
                  className="rounded-lg bg-[#161619] border border-[#26262C] overflow-hidden flex flex-col"
                >
                  {/* Reference Turnaround Sheet */}
                  <div className="relative h-44 bg-[#0A0A0B] border-b border-[#242429]">
                    {ch.referenceImageUrl && (
                      <img
                        src={ch.referenceImageUrl}
                        alt={ch.name}
                        className="w-full h-full object-cover"
                      />
                    )}
                    <div className="absolute bottom-2 right-2 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          updateCharacter(ch.id, {
                            referenceImageUrl: renderCharacterSheet(ch),
                          })
                        }
                        className="flex items-center gap-1 px-2 py-1 rounded bg-black/80 hover:bg-[#1E232D] text-[10px] text-[#E5A93B] border border-white/15"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Refresh Sheet
                      </button>
                      <label className="flex items-center gap-1 px-2 py-1 rounded bg-black/80 hover:bg-[#1E232D] text-[10px] text-[#E5E9F0] border border-white/15 cursor-pointer">
                        <Upload className="w-3 h-3" />
                        Upload Ref
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              readFileAsDataUrl(f, (url) =>
                                updateCharacter(ch.id, { referenceImageUrl: url })
                              );
                            }
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  {/* Character Continuity Fields */}
                  <div className="p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-1">
                        <input
                          value={ch.name}
                          onChange={(e) => updateCharacter(ch.id, { name: e.target.value })}
                          className="bg-transparent text-[14px] font-semibold text-[#F2F4F8] focus:outline-none focus:border-b focus:border-[#E5A93B] w-40"
                        />
                        <input
                          value={ch.handle}
                          onChange={(e) => updateCharacter(ch.id, { handle: e.target.value })}
                          className="font-mono text-[11px] bg-[#0D0D0F] border border-[#262B36] rounded px-2 py-0.5 text-[#E5A93B] w-28"
                        />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="flex items-center gap-1 font-mono text-[10px] px-2 py-0.5 rounded bg-[#14261E] text-[#6EE2AF] border border-[#254A39]">
                          <Lock className="w-2.5 h-2.5" />
                          SEED {ch.lockedSeed}
                        </span>
                        <button
                          onClick={() =>
                            onChange({
                              ...bible,
                              characters: bible.characters.filter((c) => c.id !== ch.id),
                            })
                          }
                          className="p-1 rounded text-[#7F8796] hover:text-[#E5484D]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label className="text-[10px] font-mono uppercase text-[#7C8594]">
                          Visual DNA (Face / Hair / Build)
                        </label>
                        <textarea
                          rows={3}
                          value={ch.visualDna}
                          onChange={(e) => updateCharacter(ch.id, { visualDna: e.target.value })}
                          className="w-full rounded bg-[#0D0F12] border border-[#26262C] p-2 text-[11px] text-[#DCE1EA] resize-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-mono uppercase text-[#7C8594]">
                          Signature Wardrobe Lock
                        </label>
                        <textarea
                          rows={3}
                          value={ch.wardrobe}
                          onChange={(e) => updateCharacter(ch.id, { wardrobe: e.target.value })}
                          className="w-full rounded bg-[#0D0F12] border border-[#26262C] p-2 text-[11px] text-[#DCE1EA] resize-none"
                        />
                      </div>
                    </div>

                    {/* Locked Voice Profile */}
                    <div className="p-2.5 rounded bg-[#111113] border border-[#222733] space-y-2">
                      <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase text-[#7CC2F5]">
                        <Mic className="w-3 h-3" />
                        <span>Locked Voice Profile (Consistent Across All Shots)</span>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          value={ch.voiceProfile.providerVoiceId}
                          onChange={(e) =>
                            updateCharacter(ch.id, {
                              voiceProfile: {
                                ...ch.voiceProfile,
                                providerVoiceId: e.target.value,
                              },
                            })
                          }
                          placeholder="ElevenLabs / TTS Voice ID"
                          className="col-span-2 rounded bg-[#161619] border border-[#28282E] px-2 py-1 font-mono text-[10px] text-[#CFD5E0]"
                        />
                        <input
                          type="number"
                          step="0.02"
                          min="0.65"
                          max="1.35"
                          value={ch.voiceProfile.pitch}
                          onChange={(e) =>
                            updateCharacter(ch.id, {
                              voiceProfile: {
                                ...ch.voiceProfile,
                                pitch: parseFloat(e.target.value) || 1,
                              },
                            })
                          }
                          title="Locked Pitch"
                          className="rounded bg-[#161619] border border-[#28282E] px-2 py-1 font-mono text-[10px] text-[#CFD5E0]"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* PROPS */}
          {subTab === 'props' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {bible.props.map((pr) => (
                <div
                  key={pr.id}
                  className="rounded-lg bg-[#161619] border border-[#26262C] overflow-hidden"
                >
                  <div className="relative h-36 bg-[#0A0A0B] border-b border-[#242429]">
                    {pr.referenceImageUrl && (
                      <img
                        src={pr.referenceImageUrl}
                        alt={pr.name}
                        className="w-full h-full object-cover"
                      />
                    )}
                    <label className="absolute bottom-2 right-2 flex items-center gap-1 px-2 py-1 rounded bg-black/80 text-[10px] text-[#E5E9F0] border border-white/15 cursor-pointer">
                      <Upload className="w-3 h-3" />
                      Upload Ref
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) {
                            readFileAsDataUrl(f, (url) =>
                              onChange({
                                ...bible,
                                props: bible.props.map((p) =>
                                  p.id === pr.id ? { ...p, referenceImageUrl: url } : p
                                ),
                              })
                            );
                          }
                        }}
                      />
                    </label>
                  </div>
                  <div className="p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <input
                        value={pr.name}
                        onChange={(e) =>
                          onChange({
                            ...bible,
                            props: bible.props.map((p) =>
                              p.id === pr.id ? { ...p, name: e.target.value } : p
                            ),
                          })
                        }
                        className="bg-transparent text-[13px] font-semibold text-[#F2F4F8] focus:outline-none"
                      />
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[10px] text-[#6EE2AF]">{pr.handle}</span>
                        <button
                          onClick={() =>
                            onChange({
                              ...bible,
                              props: bible.props.filter((p) => p.id !== pr.id),
                            })
                          }
                          className="p-1 text-[#7F8796] hover:text-[#E5484D]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={2}
                      value={pr.description}
                      onChange={(e) =>
                        onChange({
                          ...bible,
                          props: bible.props.map((p) =>
                            p.id === pr.id ? { ...p, description: e.target.value } : p
                          ),
                        })
                      }
                      className="w-full rounded bg-[#0D0F12] border border-[#26262C] p-2 text-[11px] text-[#DCE1EA] resize-none"
                    />
                    <input
                      value={pr.material}
                      onChange={(e) =>
                        onChange({
                          ...bible,
                          props: bible.props.map((p) =>
                            p.id === pr.id ? { ...p, material: e.target.value } : p
                          ),
                        })
                      }
                      placeholder="Material & finish specs"
                      className="w-full rounded bg-[#0D0F12] border border-[#26262C] px-2.5 py-1.5 text-[11px] text-[#CFD5E0]"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* LOCATIONS */}
          {subTab === 'locations' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {bible.locations.map((loc) => (
                <div
                  key={loc.id}
                  className="rounded-lg bg-[#161619] border border-[#26262C] overflow-hidden"
                >
                  <div className="relative h-36 bg-[#0A0A0B] border-b border-[#242429]">
                    {loc.referenceImageUrl && (
                      <img
                        src={loc.referenceImageUrl}
                        alt={loc.name}
                        className="w-full h-full object-cover"
                      />
                    )}
                    <label className="absolute bottom-2 right-2 flex items-center gap-1 px-2 py-1 rounded bg-black/80 text-[10px] text-[#E5E9F0] border border-white/15 cursor-pointer">
                      <Upload className="w-3 h-3" />
                      Upload Set Ref
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) {
                            readFileAsDataUrl(f, (url) =>
                              onChange({
                                ...bible,
                                locations: bible.locations.map((l) =>
                                  l.id === loc.id ? { ...l, referenceImageUrl: url } : l
                                ),
                              })
                            );
                          }
                        }}
                      />
                    </label>
                  </div>
                  <div className="p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <input
                        value={loc.name}
                        onChange={(e) =>
                          onChange({
                            ...bible,
                            locations: bible.locations.map((l) =>
                              l.id === loc.id ? { ...l, name: e.target.value } : l
                            ),
                          })
                        }
                        className="bg-transparent text-[13px] font-semibold text-[#F2F4F8] focus:outline-none flex-1"
                      />
                      <button
                        onClick={() =>
                          onChange({
                            ...bible,
                            locations: bible.locations.filter((l) => l.id !== loc.id),
                          })
                        }
                        className="p-1 text-[#7F8796] hover:text-[#E5484D]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={loc.description}
                      onChange={(e) =>
                        onChange({
                          ...bible,
                          locations: bible.locations.map((l) =>
                            l.id === loc.id ? { ...l, description: e.target.value } : l
                          ),
                        })
                      }
                      className="w-full rounded bg-[#0D0F12] border border-[#26262C] p-2 text-[11px] text-[#DCE1EA] resize-none"
                    />
                    <input
                      value={loc.lighting}
                      onChange={(e) =>
                        onChange({
                          ...bible,
                          locations: bible.locations.map((l) =>
                            l.id === loc.id ? { ...l, lighting: e.target.value } : l
                          ),
                        })
                      }
                      placeholder="Lighting setup"
                      className="w-full rounded bg-[#0D0F12] border border-[#26262C] px-2.5 py-1.5 text-[11px] text-[#CFD5E0]"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* GLOBAL LOOK & CAMERA LOCK */}
          {subTab === 'look' && (
            <div className="max-w-3xl rounded-lg bg-[#161619] border border-[#26262C] p-5 space-y-4">
              <div>
                <h2 className="text-[14px] font-semibold text-[#F2F4F8]">
                  Global Cinematography &amp; Style Guardrails
                </h2>
                <p className="text-[11px] text-[#8A92A0] mt-0.5">
                  Automatically prepended to every AI Image, Region Inpaint, and Video request so every frame looks shot on the same camera package.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] text-[#B8C0CE]">Aspect Ratio</label>
                  <select
                    value={bible.look.aspectRatio}
                    onChange={(e) =>
                      onChange({
                        ...bible,
                        look: { ...bible.look, aspectRatio: e.target.value as AspectRatio },
                      })
                    }
                    className="w-full rounded bg-[#0D0F12] border border-[#262B36] px-2.5 py-1.5 text-[12px] text-[#DCE1EA]"
                  >
                    {(Object.keys(ASPECT_RATIO_DIMENSIONS) as AspectRatio[]).map((ar) => (
                      <option key={ar} value={ar}>
                        {ASPECT_RATIO_DIMENSIONS[ar].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-[#B8C0CE]">Frame Rate</label>
                  <select
                    value={bible.look.fps}
                    onChange={(e) =>
                      onChange({
                        ...bible,
                        look: { ...bible.look, fps: Number(e.target.value) as 24 | 30 },
                      })
                    }
                    className="w-full rounded bg-[#0D0F12] border border-[#262B36] px-2.5 py-1.5 text-[12px] text-[#DCE1EA]"
                  >
                    <option value={24}>24 fps (Cinema)</option>
                    <option value={30}>30 fps (Broadcast)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-[#B8C0CE]">Default Print LUT</label>
                  <select
                    value={bible.look.defaultLut}
                    onChange={(e) =>
                      onChange({
                        ...bible,
                        look: { ...bible.look, defaultLut: e.target.value as LutPreset },
                      })
                    }
                    className="w-full rounded bg-[#0D0F12] border border-[#262B36] px-2.5 py-1.5 text-[12px] text-[#DCE1EA]"
                  >
                    {(Object.keys(LUT_PRESET_INFO) as LutPreset[]).map((k) => (
                      <option key={k} value={k}>
                        {LUT_PRESET_INFO[k].name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-[#B8C0CE]">
                  Global Character Reference Sheet Format (360-Degree Consistency Lock)
                </label>
                <select
                  value={bible.look.characterSheetLayout || '5-view-turnaround'}
                  onChange={(e) =>
                    onChange({
                      ...bible,
                      look: {
                        ...bible.look,
                        characterSheetLayout: e.target.value as CharacterSheetLayout,
                      },
                    })
                  }
                  className="w-full rounded bg-[#0D0F12] border border-[#262B36] px-2.5 py-1.5 text-[12px] text-[#DCE1EA]"
                >
                  {(Object.keys(CHARACTER_SHEET_LAYOUT_META) as CharacterSheetLayout[]).map((key) => (
                    <option key={key} value={key}>
                      {CHARACTER_SHEET_LAYOUT_META[key].label}
                    </option>
                  ))}
                </select>
                <p className="text-[10.5px] text-[#7D8696]">
                  Default 5-View Full Turnaround generates Front, Back, Right Side, Left Side, and Face Close-Up on one sheet so AI maintains full-body &amp; facial consistency across every camera angle.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] text-[#B8C0CE]">Camera Body</label>
                  <input
                    value={bible.look.cameraSpec}
                    onChange={(e) =>
                      onChange({ ...bible, look: { ...bible.look, cameraSpec: e.target.value } })
                    }
                    className="w-full rounded bg-[#0D0F12] border border-[#262B36] px-2.5 py-1.5 text-[12px] text-[#ECEFF4]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-[#B8C0CE]">Lens Package</label>
                  <input
                    value={bible.look.lensSpec}
                    onChange={(e) =>
                      onChange({ ...bible, look: { ...bible.look, lensSpec: e.target.value } })
                    }
                    className="w-full rounded bg-[#0D0F12] border border-[#262B36] px-2.5 py-1.5 text-[12px] text-[#ECEFF4]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-[#B8C0CE]">
                  Mandatory Style Prefix (Injected into All Generations)
                </label>
                <textarea
                  rows={3}
                  value={bible.look.stylePrefix}
                  onChange={(e) =>
                    onChange({ ...bible, look: { ...bible.look, stylePrefix: e.target.value } })
                  }
                  className="w-full rounded bg-[#0D0F12] border border-[#262B36] p-2.5 text-[12px] text-[#ECEFF4] resize-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-[#B8C0CE]">
                  Negative Prompt Guardrails (Anti-Drift &amp; Quality Lock)
                </label>
                <textarea
                  rows={2}
                  value={bible.look.negativePrompt}
                  onChange={(e) =>
                    onChange({ ...bible, look: { ...bible.look, negativePrompt: e.target.value } })
                  }
                  className="w-full rounded bg-[#0D0F12] border border-[#262B36] p-2.5 text-[12px] text-[#ECEFF4] resize-none"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
