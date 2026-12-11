export type Locale = 'en' | 'id';

export type WorkspaceTab = 'studio' | 'script' | 'casting' | 'ugc' | 'bible' | 'providers';

export type UgcFramework =
  | 'pas'
  | 'honest-review'
  | 'unboxing-asmr'
  | 'three-reasons'
  | 'before-after';

export type UgcPlatform = 'tiktok-shop' | 'shopee-video' | 'reels' | 'shorts';

export interface UgcHookVariant {
  id: string;
  angle: string;
  text: string;
}

export interface UgcBeatDraft {
  id: string;
  stage: 'HOOK' | 'PROBLEM' | 'PRODUCT B-ROLL' | 'DEMO & PROOF' | 'CTA';
  duration: number;
  shotType: string;
  cameraMotion: CameraMotion;
  visualDirection: string;
  voiceOver: string;
  onScreenCaption: string;
  sfxPreset: SfxPreset;
  previewUrl: string;
}

export interface UgcProductBrief {
  productName: string;
  brandName: string;
  category: string;
  pricePromo: string;
  sellingPoints: string[];
  targetAudience: string;
  painPoint: string;
  ctaText: string;
  productImageUrl: string;
  platform: UgcPlatform;
  framework: UgcFramework;
  language: Locale;
  durationSeconds: number;
  creatorId: string;
  creatorName: string;
  creatorVibe: string;
  creatorOutfit: string;
  creatorSetting: string;
  creatorAvatarUrl: string;
  cameraStyle: string;
}

export type VisualArtStyle =
  | 'realistic'
  | 'anime'
  | 'stylized-3d'
  | 'neo-noir'
  | 'painterly'
  | 'comic'
  | 'custom';

export type DurationUnit = 'seconds' | 'minutes' | 'hours';

export type CanvasMode = 'graph' | 'frame';

export type AspectRatio = '16:9' | '2.39:1' | '9:16' | '4:3' | '1:1';

export type CameraMotion =
  | 'static'
  | 'push-in'
  | 'pull-out'
  | 'pan-left'
  | 'pan-right'
  | 'tilt-up'
  | 'handheld';

export type TransitionType = 'cut' | 'dissolve' | 'fade-black';

export type LutPreset =
  | 'neutral'
  | 'kodak-2383'
  | 'neo-noir'
  | 'bleach-bypass'
  | 'golden-hour'
  | 'mono-35mm';

export type CaptionStyleId =
  | 'cinema-clean'
  | 'capcut-yellow'
  | 'tiktok-pill'
  | 'minimal-lower'
  | 'editorial-top';

export type BgmPresetId =
  | 'none'
  | 'noir-synth'
  | 'lofi-ugc'
  | 'upbeat-affiliate'
  | 'cinema-piano'
  | 'tension-pulse'
  | 'custom';

export interface CaptionStyleConfig {
  preset: CaptionStyleId;
  position: 'bottom' | 'middle' | 'top';
  fontSize: number; // 12 to 24
  karaokeHighlight?: boolean; // CapCut word-by-word active highlight
  highlightColor?: string;
}

export interface BgmTrackConfig {
  preset: BgmPresetId;
  title: string;
  audioUrl?: string;
  volume: number; // 0 to 1
  muted: boolean;
  autoDucking?: boolean; // Automatically lower music when A1 Voice speaks
  duckLevel?: number; // 0.15 to 0.75 multiplier while speaking
}

export type KeyframeEasing = 'linear' | 'ease-in-out' | 'punch';

export interface ShotKeyframes {
  enabled: boolean;
  startScale: number;
  startX: number; // %
  startY: number; // %
  endScale: number;
  endX: number; // %
  endY: number; // %
  easing: KeyframeEasing;
}

export type OverlayKind = 'badge' | 'image' | 'text-callout';

export interface OverlayItem {
  id: string;
  kind: OverlayKind;
  label: string;
  text?: string;
  imageUrl?: string;
  accentColor: string;
  startTime: number; // seconds from timeline 0
  duration: number; // seconds
  x: number; // 5..95 (%) center X
  y: number; // 5..95 (%) center Y
  scale: number; // 0.4..2.0
  opacity: number; // 0.1..1.0
}
export type SfxPreset =
  | 'none'
  | 'rain-night'
  | 'subway-rumble'
  | 'footsteps-wet'
  | 'clock-tick'
  | 'city-wind'
  | 'tension-drone'
  | 'camera-shutter'
  | 'door-chime'
  | 'custom';

export interface CanvasPoint {
  x: number;
  y: number;
}

export interface ColorGrade {
  lut: LutPreset;
  exposure: number; // -40 to +40
  contrast: number; // -40 to +40
  saturation: number; // -100 to +60
  temperature: number; // -40 (cool) to +40 (warm)
  vignette: number; // 0 to 100
  grain: number; // 0 to 100
  letterbox: boolean;
}

export interface FrameTransform {
  scale: number; // 1.0 to 2.2
  offsetX: number; // -30 to +30 (%)
  offsetY: number; // -30 to +30 (%)
  flipX: boolean;
}

export interface NormalizedBox {
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0..1
  h: number; // 0..1
}

export interface RegionAnnotation {
  id: string;
  index: number;
  box: NormalizedBox;
  comment: string;
  tag: string;
  linkedEntityId?: string;
  scope: 'inpaint' | 'video' | 'note';
  status: 'open' | 'applying' | 'applied' | 'resolved';
  createdAt: string;
  resultRevisionId?: string;
}

export interface GraphCommentBox {
  id: string;
  x: number; // world canvas coords
  y: number;
  w: number;
  h: number;
  comment: string;
  tag: string;
  targetShotIds: string[];
  status: 'open' | 'applied' | 'resolved';
  createdAt: string;
}

export interface ShotRevision {
  id: string;
  version: number;
  mediaType: 'image' | 'video';
  mediaUrl: string;
  promptUsed: string;
  providerUsed: string;
  seed: number;
  note: string;
  regionBox?: NormalizedBox;
  createdAt: string;
}

export interface VoiceTrack {
  characterId?: string;
  speakerName: string;
  text: string;
  audioUrl?: string;
  voiceId?: string;
  pitch: number; // 0.6 to 1.4
  rate: number; // 0.7 to 1.3
  volume: number; // 0 to 1
  status: 'idle' | 'generating' | 'ready';
}

export interface SfxTrack {
  preset: SfxPreset;
  prompt: string;
  audioUrl?: string;
  volume: number; // 0 to 1
  status: 'idle' | 'generating' | 'ready';
}

export interface Shot {
  id: string;
  code: string; // e.g., SH01
  sceneNumber: number;
  title: string;
  shotType: string; // e.g., "Medium Close-Up, 40mm"
  duration: number; // seconds (1 - 15)
  transition: TransitionType;
  actionPrompt: string;
  cameraMotion: CameraMotion;
  playbackRate?: number; // 0.5 to 2.0
  characterIds: string[];
  propIds: string[];
  locationId?: string;
  parentShotId?: string; // visual continuity link from previous shot
  canvasPos: CanvasPoint;
  seed: number;
  mediaType: 'image' | 'video';
  mediaUrl: string;
  activeRevisionId: string;
  revisions: ShotRevision[];
  annotations: RegionAnnotation[];
  grade: ColorGrade;
  transform: FrameTransform;
  keyframes?: ShotKeyframes;
  voice: VoiceTrack;
  sfx: SfxTrack;
  subtitle: string;
  demoSceneKey?: string;
}

export interface BibleCharacter {
  id: string;
  handle: string; // @maya
  name: string;
  role: string;
  visualDna: string;
  wardrobe: string;
  distinguishingMarks: string;
  colorTokens: string[];
  lockedSeed: number;
  referenceImageUrl?: string;
  portraitHistory?: {
    id: string;
    version: number;
    url: string;
    note: string;
    style: VisualArtStyle;
    providerUsed: string;
  }[];
  castingApproved?: boolean;
  castingNote?: string;
  scriptAppearances?: number;
  canvasPos: CanvasPoint;
  voiceProfile: {
    providerVoiceId: string;
    tone: string;
    pitch: number;
    rate: number;
  };
}

export interface BibleProp {
  id: string;
  handle: string; // #chronometer
  name: string;
  description: string;
  material: string;
  lockedSeed: number;
  referenceImageUrl?: string;
  canvasPos: CanvasPoint;
}

export interface BibleLocation {
  id: string;
  handle: string; // @station-nine
  name: string;
  environmentType?: 'interior-room' | 'building-exterior' | 'urban-street' | 'nature';
  description: string;
  spatialLayout?: string; // Fixed positions of windows, doors, walls, landmarks for 3D room continuity
  lighting: string;
  atmosphere: string;
  palette: string[];
  lockedSeed: number;
  referenceImageUrl?: string;
  setHistory?: {
    id: string;
    version: number;
    url: string;
    note: string;
    providerUsed: string;
  }[];
  setApproved?: boolean;
  canvasPos: CanvasPoint;
}

export type CharacterSheetLayout =
  | '5-view-turnaround'
  | '3-view-turnaround'
  | 'portrait-closeup';

export interface LookBible {
  aspectRatio: AspectRatio;
  fps: 24 | 30;
  artStyle?: VisualArtStyle;
  customArtStyle?: string;
  characterSheetLayout?: CharacterSheetLayout;
  cameraSpec: string;
  lensSpec: string;
  lightingStyle: string;
  stylePrefix: string;
  negativePrompt: string;
  defaultLut: LutPreset;
}

export interface ContinuityBibleData {
  characters: BibleCharacter[];
  props: BibleProp[];
  locations: BibleLocation[];
  look: LookBible;
}

export type ScriptProviderId =
  | 'demo'
  | 'openai'
  | 'gemini'
  | 'anthropic'
  | 'openrouter'
  | 'powertokens'
  | 'ollama'
  | 'custom';

export type ImageProviderId =
  | 'demo'
  | 'openai'
  | 'gemini'
  | 'powertokens'
  | 'fal'
  | 'replicate'
  | 'stability'
  | 'comfyui'
  | 'custom';

export type VideoProviderId =
  | 'demo'
  | 'powertokens'
  | 'kling'
  | 'runway'
  | 'luma'
  | 'veo'
  | 'fal-video'
  | 'replicate-video'
  | 'custom';

export type VoiceProviderId =
  | 'demo'
  | 'elevenlabs'
  | 'openai-tts'
  | 'gemini-tts'
  | 'custom';

export type SfxProviderId = 'demo' | 'elevenlabs-sfx' | 'fal-audio' | 'custom';

export interface ProviderEndpointConfig<TId extends string = string> {
  provider: TId;
  apiKey: string;
  model: string;
  baseUrl?: string;
  useLocalProxy: boolean;
  extraVoiceId?: string;
}

export interface AIProvidersConfig {
  script: ProviderEndpointConfig<ScriptProviderId>;
  image: ProviderEndpointConfig<ImageProviderId>;
  video: ProviderEndpointConfig<VideoProviderId>;
  voice: ProviderEndpointConfig<VoiceProviderId>;
  sfx: ProviderEndpointConfig<SfxProviderId>;
}

export interface FilmProject {
  id: string;
  title: string;
  logline: string;
  genre: string;
  targetDurationSeconds?: number;
  scriptText: string;
  bible: ContinuityBibleData;
  shots: Shot[];
  overlays?: OverlayItem[];
  bgm?: BgmTrackConfig;
  captionStyle?: CaptionStyleConfig;
  graphComments: GraphCommentBox[];
  updatedAt: string;
}

export type BatchProductionMode = 'full-auto' | 'image' | 'video' | 'voice' | 'sfx';

export interface BatchPipelineState {
  running: boolean;
  mode: BatchProductionMode;
  stage: 'image' | 'video' | 'voice' | 'sfx';
  stageIndex: number;
  stageTotal: number;
  current: number;
  total: number;
  shotCode: string;
  label: string;
  startedAt: number;
  completedUnits: number;
  totalUnits: number;
}

export interface BatchPipelineSummary {
  completedImages: number;
  completedVideos: number;
  completedVoices: number;
  completedSfx: number;
  cancelled: boolean;
  warnings: string[];
  elapsedSec: number;
}

export interface CompiledPromptResult {
  fullPrompt: string;
  negativePrompt: string;
  referenceImages: string[];
  lockedSeed: number;
  consistencyScore: number;
  checks: {
    label: string;
    passed: boolean;
    detail: string;
  }[];
}
