import { childElements, descend, parseXml, type Document, type Element } from './xml.js';

/** Converte segundos em beats com o tempo fixo do projeto (beats = segundos × BPM ÷ 60). */
export function secondsToBeats(seconds: number, tempoBpm: number): number {
  return (seconds * tempoBpm) / 60;
}

/** Posição do segundo marcador de warp, em beats; o valor que o Live grava em todo clip. */
const SECOND_WARP_MARKER_BEATS = 0.03125;

/**
 * Clip de áudio do Arrangement sem warp, no esquema do Live 12 (campos e ordem copiados de um
 * clip sem warp gravado pelo próprio Live). Os valores marcados aqui são só pontos de partida;
 * `buildAudioClip` sobrescreve tudo o que depende da música.
 */
const CLIP_TEMPLATE = `<AudioClip Id="0" Time="0">
  <LomId Value="0" />
  <LomIdView Value="0" />
  <CurrentStart Value="0" />
  <CurrentEnd Value="0" />
  <Loop>
    <LoopStart Value="0" />
    <LoopEnd Value="0" />
    <StartRelative Value="0" />
    <LoopOn Value="false" />
    <OutMarker Value="0" />
    <HiddenLoopStart Value="0" />
    <HiddenLoopEnd Value="0" />
  </Loop>
  <Name Value="" />
  <Annotation Value="" />
  <Color Value="4" />
  <LaunchMode Value="0" />
  <LaunchQuantisation Value="0" />
  <TimeSignature>
    <TimeSignatures>
      <RemoteableTimeSignature Id="0">
        <Numerator Value="4" />
        <Denominator Value="4" />
        <Time Value="0" />
      </RemoteableTimeSignature>
    </TimeSignatures>
  </TimeSignature>
  <Envelopes>
    <Envelopes />
  </Envelopes>
  <ScrollerTimePreserver>
    <LeftTime Value="0" />
    <RightTime Value="0" />
  </ScrollerTimePreserver>
  <TimeSelection>
    <AnchorTime Value="0" />
    <OtherTime Value="0" />
  </TimeSelection>
  <Legato Value="false" />
  <Ram Value="false" />
  <GrooveSettings>
    <GrooveId Value="-1" />
  </GrooveSettings>
  <Disabled Value="false" />
  <VelocityAmount Value="0" />
  <FollowAction>
    <FollowTime Value="4" />
    <IsLinked Value="true" />
    <LoopIterations Value="1" />
    <FollowActionA Value="4" />
    <FollowActionB Value="0" />
    <FollowChanceA Value="100" />
    <FollowChanceB Value="0" />
    <JumpIndexA Value="1" />
    <JumpIndexB Value="1" />
    <FollowActionEnabled Value="false" />
  </FollowAction>
  <Grid>
    <FixedNumerator Value="1" />
    <FixedDenominator Value="16" />
    <GridIntervalPixel Value="20" />
    <Ntoles Value="2" />
    <SnapToGrid Value="true" />
    <Fixed Value="false" />
  </Grid>
  <FreezeStart Value="0" />
  <FreezeEnd Value="0" />
  <IsWarped Value="false" />
  <TakeId Value="0" />
  <IsInKey Value="true" />
  <ScaleInformation>
    <Root Value="0" />
    <Name Value="0" />
  </ScaleInformation>
  <SampleRef>
    <FileRef>
      <RelativePathType Value="1" />
      <RelativePath Value="" />
      <Path Value="" />
      <Type Value="1" />
      <LivePackName Value="" />
      <LivePackId Value="" />
      <OriginalFileSize Value="0" />
      <OriginalCrc Value="0" />
    </FileRef>
    <LastModDate Value="0" />
    <SourceContext />
    <SampleUsageHint Value="0" />
    <DefaultDuration Value="0" />
    <DefaultSampleRate Value="44100" />
  </SampleRef>
  <Onsets>
    <UserOnsets />
    <HasUserOnsets Value="false" />
  </Onsets>
  <WarpMode Value="0" />
  <GranularityTones Value="30" />
  <GranularityTexture Value="65" />
  <FluctuationTexture Value="25" />
  <TransientResolution Value="6" />
  <TransientLoopMode Value="2" />
  <TransientEnvelope Value="100" />
  <ComplexProFormants Value="100" />
  <ComplexProEnvelope Value="128" />
  <Sync Value="true" />
  <HiQ Value="true" />
  <Fade Value="false" />
  <Fades>
    <FadeInLength Value="0" />
    <FadeOutLength Value="0" />
    <ClipFadesAreInitialized Value="true" />
    <CrossfadeInState Value="0" />
    <FadeInCurveSkew Value="0" />
    <FadeInCurveSlope Value="0" />
    <FadeOutCurveSkew Value="0" />
    <FadeOutCurveSlope Value="0" />
    <IsDefaultFadeIn Value="false" />
    <IsDefaultFadeOut Value="false" />
  </Fades>
  <PitchCoarse Value="0" />
  <PitchFine Value="0" />
  <SampleVolume Value="1" />
  <WarpMarkers>
    <WarpMarker Id="0" SecTime="0" BeatTime="0" />
    <WarpMarker Id="1" SecTime="0" BeatTime="0" />
  </WarpMarkers>
  <SavedWarpMarkersForStretched />
  <MarkersGenerated Value="true" />
  <IsSongTempoLeader Value="false" />
</AudioClip>`;

export interface ClipSpec {
  /** Identificador do clip dentro do projeto (precisa ser único). */
  readonly id: number;
  /** Nome exibido no Arrangement. */
  readonly name: string;
  readonly startBeats: number;
  readonly durationSeconds: number;
  readonly tempoBpm: number;
  readonly sample: {
    /** Caminho relativo à pasta do `.als`, com `/` como separador. */
    readonly relativePath: string;
    /** Caminho absoluto, só como reserva caso o Live não resolva o relativo. */
    readonly absolutePath: string;
    readonly fileSizeBytes: number;
    /** Data de modificação do arquivo, em segundos desde 1970. */
    readonly lastModifiedSeconds: number;
    readonly durationSamples: number;
    readonly sampleRate: number;
  };
}

/** Monta um clip de áudio sem warp, pronto para entrar no `Events` de uma track. */
export function buildAudioClip(document: Document, spec: ClipSpec): Element {
  const clip = document.importNode(parseXml(CLIP_TEMPLATE).documentElement as Element, true);
  const startBeats = num(spec.startBeats);
  const durationBeats = secondsToBeats(spec.durationSeconds, spec.tempoBpm);

  clip.setAttribute('Id', String(spec.id));
  clip.setAttribute('Time', startBeats);
  setValue(clip, ['CurrentStart'], startBeats);
  setValue(clip, ['CurrentEnd'], num(spec.startBeats + durationBeats));

  // Sem warp, os marcadores de loop ficam em segundos do próprio áudio.
  const end = num(spec.durationSeconds);
  setValue(clip, ['Loop', 'LoopEnd'], end);
  setValue(clip, ['Loop', 'OutMarker'], end);
  setValue(clip, ['Loop', 'HiddenLoopEnd'], end);
  setValue(clip, ['Name'], xmlSafe(spec.name));

  const sampleRef = required(clip, ['SampleRef']);
  const fileRef = required(sampleRef, ['FileRef']);
  setValue(fileRef, ['RelativePath'], spec.sample.relativePath);
  setValue(fileRef, ['Path'], spec.sample.absolutePath);
  setValue(fileRef, ['OriginalFileSize'], num(spec.sample.fileSizeBytes));
  setValue(sampleRef, ['LastModDate'], num(spec.sample.lastModifiedSeconds));
  setValue(sampleRef, ['DefaultDuration'], num(spec.sample.durationSamples));
  setValue(sampleRef, ['DefaultSampleRate'], num(spec.sample.sampleRate));

  // O Live grava o segundo marcador a 1/32 de beat, no tempo do projeto.
  const markers = childElements(required(clip, ['WarpMarkers']), 'WarpMarker');
  markers[1]?.setAttribute('SecTime', num((SECOND_WARP_MARKER_BEATS * 60) / spec.tempoBpm));
  markers[1]?.setAttribute('BeatTime', num(SECOND_WARP_MARKER_BEATS));

  return clip;
}

/** Número em notação decimal simples: o Live não precisa entender `1e-7`. */
function num(value: number): string {
  const text = String(value);
  if (!/e/i.test(text)) return text;
  return value.toFixed(15).replace(/0+$/, '').replace(/\.$/, '');
}

/** Remove caracteres de controle que o XML 1.0 não permite (um nome com eles deixaria o `.als` ilegível). */
export function xmlSafe(text: string): string {
  return text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '');
}

function required(parent: Element, path: string[]): Element {
  const found = descend(parent, ...path);
  if (found === undefined) throw new Error(`O modelo de clip não tem ${path.join('/')}.`);
  return found;
}

function setValue(parent: Element, path: string[], value: string): void {
  required(parent, path).setAttribute('Value', value);
}

/** Maior `Id` entre os clips de áudio e MIDI já presentes no documento (0 se não houver). */
export function highestClipId(document: Document): number {
  let highest = 0;
  for (const tag of ['AudioClip', 'MidiClip']) {
    const list = document.getElementsByTagName(tag);
    for (let i = 0; i < list.length; i++) {
      const id = Number(list.item(i)?.getAttribute('Id'));
      if (Number.isFinite(id) && id > highest) highest = id;
    }
  }
  return highest;
}
