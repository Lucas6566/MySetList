import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { fail, createDiagnostic } from '@mysetlist/core';
import { describe, expect, it } from 'vitest';
import { USAGE } from '../src/help.js';
import { createDefaultDependencies, run, type CliDependencies } from '../src/run.js';
import { captureIo, makeWav, useTempDir } from './helpers.js';

const dir = useTempDir();
const base = dir.writeBase();
dir.write('musicas/Aleluia (VS).wav', makeWav(30));
dir.write('musicas/Pad em Ré.wav', makeWav(20));
dir.write('musicas/Santo (VS).wav', makeWav(10));

const baseManifest = {
  base: 'base.als',
  output: 'saida',
  name: 'Culto',
  songs: [
    { name: 'Aleluia', vs: 'musicas/Aleluia (VS).wav' },
    { name: 'Pad em Ré', click: 'musicas/Pad em Ré.wav' },
    { name: 'Santo', vs: 'musicas/Santo (VS).wav' },
  ],
};

let counter = 0;
/** Grava um manifesto novo (saída em pasta própria, para os testes não colidirem) e roda o comando. */
async function generate(manifest: unknown, extra: string[] = [], deps?: CliDependencies, cwd = dir.path, folder = '') {
  const manifestPath = dir.writeJson(join(folder, `setlist-${++counter}.json`), manifest);
  const io = captureIo(cwd);
  const code = await run(['generate', manifestPath, ...extra], io, deps);
  return { code, out: io.out, err: io.err, manifestPath };
}
const withOutput = (extra: object = {}) => ({ ...baseManifest, base, output: join(dir.path, `saida-${counter + 1}`), ...extra });

describe('mysetlist generate, de ponta a ponta', () => {
  it('gera o projeto, mostra o andamento e o resumo e sai com 0', async () => {
    const manifest = withOutput();
    const { code, out, err } = await generate(manifest);

    expect(err).toBe('');
    expect(code).toBe(0);
    expect(out).toContain('Conferindo 3 música(s) e o projeto-base...');
    expect(out).toContain('Gerando o projeto...');
    // Copia primeiro os VS e depois os clicks; a ordem exata não importa, só que cada cópia é anunciada.
    expect(out.match(/^ {2}Copiando \((\d)\/3\) /gm)).toEqual(['  Copiando (1/3) ', '  Copiando (2/3) ', '  Copiando (3/3) ']);
    for (const file of ['01 - Aleluia - VS.wav', '02 - Pad em Ré - Click.wav', '03 - Santo - VS.wav']) {
      expect(out).toContain(file);
    }
    expect(out).toContain('Projeto gerado com sucesso.');
    expect(out).toContain('  1. 0:00  Aleluia  [VS]');
    expect(out).toContain('  2. 0:30  Pad em Ré  [Click]');
    expect(out).toContain('  3. 0:50  Santo  [VS]');
    expect(out).toContain('Duração total: 1:00');

    const alsPath = join(manifest.output, 'Culto Project', 'Culto.als');
    expect(out).toContain(`Arquivo do Live: ${alsPath}`);
    const xml = gunzipSync(readFileSync(alsPath)).toString('utf8');
    expect(xml.match(/<AudioClip /g)).toHaveLength(3);
    expect(readdirSync(join(manifest.output, 'Culto Project', 'Samples', 'Imported')).sort()).toEqual([
      '01 - Aleluia - VS.wav',
      '02 - Pad em Ré - Click.wav',
      '03 - Santo - VS.wav',
    ]);
  });

  it('mostra todos os problemas de uma vez, por música, e não gera nada (código 1)', async () => {
    const manifest = withOutput({
      songs: [
        { name: 'Aleluia', vs: 'musicas/não existe.wav' },
        { name: 'Santo', vs: 'musicas/Santo (VS).wav', click: 'musicas/Pad em Ré.wav' },
        { name: 'Glória', vs: 'musicas/Glória.wav' },
      ],
    });
    const { code, out, err } = await generate({ ...manifest, base: 'não existe.als' });

    expect(code).toBe(1);
    expect(out).not.toContain('Projeto gerado');
    expect(err).toContain('Não foi possível gerar o projeto:');
    expect(err).toMatch(/Geral\n {2}- erro: .*projeto-base/);
    expect(err).toContain('Música "Aleluia"\n  - erro (VS): ');
    expect(err).toContain('Música "Santo"\n');
    expect(err).toContain('Música "Glória"\n  - erro (VS): ');
    // O prefixo "Música "X" (VS): " vai no título do grupo, não se repete em cada linha.
    expect(err).not.toContain('Música "Aleluia" (VS):');
    expect(existsSync(manifest.output)).toBe(false);
  });

  it('não sobrescreve um projeto que já existe (código 1)', async () => {
    const manifest = withOutput();
    const first = await generate(manifest);
    expect(first.code).toBe(0);

    const alsPath = join(manifest.output, 'Culto Project', 'Culto.als');
    const before = readFileSync(alsPath);
    const second = await generate(manifest);

    expect(second.code).toBe(1);
    expect(second.err).toContain('Geral');
    expect(second.err).toContain(join(manifest.output, 'Culto Project'));
    expect(readFileSync(alsPath).equals(before)).toBe(true);
  });

  it('manifesto inexistente, pasta no lugar do arquivo e JSON inválido são erros claros (código 1)', async () => {
    const missing = captureIo(dir.path);
    expect(await run(['generate', join(dir.path, 'nao-existe.json')], missing)).toBe(1);
    expect(missing.err).toContain('O manifesto não foi encontrado:');

    const folder = captureIo(dir.path);
    expect(await run(['generate', dir.path], folder)).toBe(1);
    expect(folder.err).toContain('aponta para uma pasta');

    const broken = dir.write('quebrado.json', '{ "songs": [ ');
    const invalid = captureIo(dir.path);
    expect(await run(['generate', broken], invalid)).toBe(1);
    expect(invalid.err).toContain('não é um JSON válido');
  });

  it('as opções do comando prevalecem sobre o manifesto, e valem a partir da pasta atual', async () => {
    const manifest = withOutput();
    const cwd = dir.path;
    const { code, err } = await generate(manifest, ['--name', 'Outro Nome', '--output', 'saida-da-opcao'], undefined, cwd);

    expect(err).toBe('');
    expect(code).toBe(0);
    expect(existsSync(join(cwd, 'saida-da-opcao', 'Outro Nome Project', 'Outro Nome.als'))).toBe(true);
    expect(existsSync(join(manifest.output, 'Culto Project'))).toBe(false);
  });

  it('caminhos do manifesto valem a partir da pasta do manifesto, não da pasta atual', async () => {
    const manifest = { ...baseManifest, base: '../base.als', output: '../saida-relativa', songs: [{ name: 'Aleluia', vs: '../musicas/Aleluia (VS).wav' }] };
    const elsewhere = useTempDir('outro lugar');
    const { code, err } = await generate(manifest, [], undefined, elsewhere.path, 'manifestos');

    expect(err).toBe('');
    expect(code).toBe(0);
    expect(existsSync(join(dir.path, 'saida-relativa', 'Culto Project', 'Culto.als'))).toBe(true);
  });

  it('falta de base ou de saída diz que pode vir do manifesto ou da opção (código 1)', async () => {
    const { code, err } = await generate({ songs: baseManifest.songs });
    expect(code).toBe(1);
    expect(err).toContain('--base');
    expect(err).toContain('--output');
  });

  it('um campo desconhecido no manifesto vira aviso, sem impedir a geração', async () => {
    const { code, err, out } = await generate(withOutput({ tempo: 120 }));
    expect(code).toBe(0);
    expect(out).toContain('Projeto gerado com sucesso.');
    expect(err).toContain('1 aviso');
    expect(err).toContain('tempo');
  });

  it('usa os nomes de track da opção quando o manifesto não os traz', async () => {
    const { code, err } = await generate(withOutput(), ['--track-vs', 'Não existe']);
    expect(code).toBe(1);
    expect(err).toContain('Não existe');
  });

  it('--help mostra a ajuda com o exemplo de manifesto e sai com 0', async () => {
    const io = captureIo(dir.path);
    expect(await run(['--help'], io)).toBe(0);
    expect(io.out).toBe(USAGE);
    expect(io.out).toContain('"songs"');
    expect(io.err).toBe('');
  });

  it('erro de uso mostra a causa e a ajuda no stderr e sai com 1', async () => {
    const io = captureIo(dir.path);
    expect(await run(['gerar'], io)).toBe(1);
    expect(io.err).toContain('"gerar"');
    expect(io.err).toContain(USAGE);
    expect(io.out).toBe('');
  });

  it('uma falha inesperada vira "Erro inesperado" e código 2, sem lançar', async () => {
    const real = createDefaultDependencies();
    const exploding: CliDependencies = {
      probe: real.probe,
      exporter: {
        check: async () => {
          throw new Error('disco pegou fogo');
        },
        export: real.exporter.export,
      },
    };
    const { code, err } = await generate(withOutput(), [], exploding);
    expect(code).toBe(2);
    expect(err).toContain('Erro inesperado');
    expect(err).toContain('disco pegou fogo');
  });

  it('um erro de exportação previsto continua sendo código 1', async () => {
    const real = createDefaultDependencies();
    const refusing: CliDependencies = {
      probe: real.probe,
      exporter: {
        check: real.exporter.check,
        export: async () => fail([createDiagnostic('error', 'OUTPUT_WRITE_FAILED', 'Não foi possível gravar o projeto.')]),
      },
    };
    const { code, err } = await generate(withOutput(), [], refusing);
    expect(code).toBe(1);
    expect(err).toContain('Não foi possível gravar o projeto.');
  });
});
