import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { colors } from '../../styles/colors';
import { LinhaOpcional } from '../lactacao/LinhaOpcional';
import { FolhaBase, RolarAoAbrir, estilosFolha as s } from '../lactacao/FolhaBase';
import { DatePickerModal } from '../DatePickerModal';
import { useNfcScan } from '../../hooks/useNfcScan';
import { createBufalo, getBufaloByBrincoAndSexo, getRacas } from '../../services/bufaloService';
import { registrarPesagem } from '../../services/manejoService';
import { buscarPorTag, racasMaisUsadas, sugestoesDaMae, type LinhaAnimal } from '../../services/rebanhoService';
import { BRINCO_MAX, NOME_MAX, nomeParaEnvio, pesagemAoNascer, validarNovo } from './validacaoNovo';
import { estilosLida as e } from './estilosLida';

type Origem = 'nasceu' | 'comprado';
type Raca = { idRaca: string; nome: string };
type Ref = { id: string; brinco: string };
const MATURIDADES = ['B', 'N', 'V', 'T'] as const;
const ESCORES = [1, 2, 3, 4, 5];

type Props = {
  propriedadeId: string;
  onSalvo: (brinco: string) => void;
  onFechar: () => void;
};

/** Novo animal: "nasceu aqui" (mãe, pai e raça sugeridos) ou "comprado" (tudo escolhido). */
export const FolhaNovoAnimal: React.FC<Props> = ({ propriedadeId, onSalvo, onFechar }) => {
  const { t } = useTranslation('rebanho');
  const { scan } = useNfcScan();
  const [origem, setOrigem] = useState<Origem | null>(null);
  const [brinco, setBrinco] = useState('');
  const [sexo, setSexo] = useState<'M' | 'F' | null>(null);
  const [maturidade, setMaturidade] = useState<(typeof MATURIDADES)[number]>('B');
  const [nascimento, setNascimento] = useState<string | null>(dayjs().format('YYYY-MM-DD'));
  const [pickerAberto, setPickerAberto] = useState(false);

  const [racas, setRacas] = useState<Raca[]>([]);
  const [maisUsadas, setMaisUsadas] = useState<string[]>([]);
  const [todasRacas, setTodasRacas] = useState(false);
  const [idRaca, setIdRaca] = useState<string | null>(null);

  const [maeTxt, setMaeTxt] = useState('');
  const [maesAchadas, setMaesAchadas] = useState<LinhaAnimal[]>([]);
  const [mae, setMae] = useState<Ref | null>(null);
  const [pai, setPai] = useState<Ref | null>(null);

  const [extrasAbertos, setExtrasAbertos] = useState(false);
  const [nome, setNome] = useState('');
  const [pesoNascer, setPesoNascer] = useState('');
  const [escoreNascer, setEscoreNascer] = useState<number | null>(null);
  const [microchip, setMicrochip] = useState('');
  const [brincoPai, setBrincoPai] = useState('');
  const [brincoMae, setBrincoMae] = useState('');

  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const trava = useRef(false);

  useEffect(() => {
    getRacas().then(setRacas).catch(err => console.error('FolhaNovoAnimal: raças', err));
    racasMaisUsadas(propriedadeId).then(setMaisUsadas).catch(err => console.error('FolhaNovoAnimal: mais usadas', err));
  }, [propriedadeId]);

  const escolherOrigem = (o: Origem) => {
    setOrigem(o);
    setErro(null);
    setExtrasAbertos(false);
    if (o === 'nasceu') {
      setMaturidade('B');
      setNascimento(dayjs().format('YYYY-MM-DD'));
    } else {
      setNascimento(null);
    }
  };

  const buscarMae = async (txt: string) => {
    setMaeTxt(txt);
    setErro(null);
    if (!txt.trim()) {
      setMaesAchadas([]);
      return;
    }
    try {
      const achadas = await buscarPorTag(propriedadeId, txt);
      setMaesAchadas(achadas.filter(a => a.sexo === 'F'));
    } catch (err) {
      console.error('FolhaNovoAnimal: buscar mãe', err);
    }
  };

  const escolherMae = async (a: LinhaAnimal) => {
    setMae({ id: a.id, brinco: a.brinco });
    setMaeTxt('');
    setMaesAchadas([]);
    setErro(null);
    try {
      const sug = await sugestoesDaMae(a.id);
      setPai(sug.pai);
      if (sug.idRaca) setIdRaca(sug.idRaca);
    } catch (err) {
      console.error('FolhaNovoAnimal: sugestões da mãe', err);
    }
  };

  const lerChip = async () => {
    const tag = await scan();
    if (tag) setMicrochip(tag);
  };

  const mensagemErro = (chave: 'brinco' | 'sexo' | 'mae') => t(`v2.novo.erros.${chave}`);

  const salvar = async () => {
    if (trava.current || !origem) return;
    const v = validarNovo({ brinco, sexo, origem, maeId: mae?.id ?? null });
    if (!v.ok) {
      setErro(mensagemErro(v.erro));
      return;
    }
    const nascer = origem === 'nasceu' ? pesagemAoNascer(pesoNascer, escoreNascer) : { ok: true as const, pesagem: null };
    if (!nascer.ok) {
      setErro(t(`v2.novo.erros.${nascer.erro}`));
      return;
    }
    trava.current = true;
    setSalvando(true);
    setErro(null);
    try {
      let idPai: string | null = origem === 'nasceu' ? pai?.id ?? null : null;
      let idMae: string | null = origem === 'nasceu' ? mae?.id ?? null : null;
      if (origem === 'comprado') {
        if (brincoPai.trim()) {
          const p = await getBufaloByBrincoAndSexo(propriedadeId, brincoPai.trim(), 'M');
          if (!p) throw new Error('pai');
          idPai = p.idBufalo;
        }
        if (brincoMae.trim()) {
          const m = await getBufaloByBrincoAndSexo(propriedadeId, brincoMae.trim(), 'F');
          if (!m) throw new Error('maeNaoAchada');
          idMae = m.idBufalo;
        }
      }
      const payload = {
        nome: nomeParaEnvio(nome, brinco),
        brinco: brinco.trim(),
        microchip: origem === 'comprado' ? microchip.trim() : '',
        dt_nascimento: nascimento,
        sexo,
        nivel_maturidade: origem === 'nasceu' ? 'B' : maturidade,
        id_raca: idRaca,
        id_pai: idPai,
        id_mae: idMae,
        status: true,
        categoria: 'PA',
        id_propriedade: propriedadeId,
      };
      const limpo = Object.fromEntries(Object.entries(payload).filter(([, x]) => x !== null && x !== undefined && x !== ''));
      const criado = await createBufalo(limpo);
      if (nascer.pesagem) {
        try {
          await registrarPesagem({
            propriedadeId,
            bufaloId: criado.id,
            peso: nascer.pesagem.peso,
            escore: nascer.pesagem.escore,
            tipoPesagem: 'Mensal',
            quando: nascimento ? dayjs(nascimento).toDate() : new Date(),
          });
        } catch (err) {
          console.error('FolhaNovoAnimal: peso ao nascer', err);
        }
      }
      onSalvo(brinco.trim());
    } catch (err) {
      const m = err instanceof Error ? err.message : '';
      setErro(m === 'pai' || m === 'maeNaoAchada' ? t(`v2.novo.erros.${m}`) : t('v2.novo.erroSalvar'));
      trava.current = false;
      setSalvando(false);
    }
  };

  const racaNome = (id: string) => racas.find(r => r.idRaca === id)?.nome ?? '';
  const chipsRaca = todasRacas
    ? racas
    : maisUsadas.map(id => racas.find(r => r.idRaca === id)).filter((r): r is Raca => !!r);
  const racaSelForaDaLista = idRaca && !chipsRaca.some(r => r.idRaca === idRaca) ? racas.find(r => r.idRaca === idRaca) : null;
  const chips = racaSelForaDaLista ? [racaSelForaDaLista, ...chipsRaca] : chipsRaca;

  if (!origem) {
    return (
      <FolhaBase onFechar={onFechar}>
        <Text style={e.pergunta}>{t('v2.novo.titulo')}</Text>
        <Text style={e.dica}>{t('v2.novo.pergunta')}</Text>
        {(['nasceu', 'comprado'] as Origem[]).map(o => (
          <TouchableOpacity key={o} style={e.opcao} onPress={() => escolherOrigem(o)} accessibilityRole="button">
            <Text style={e.opcaoTxt}>{t(`v2.novo.${o}`)}</Text>
            <Text style={e.opcaoFim}>›</Text>
          </TouchableOpacity>
        ))}
      </FolhaBase>
    );
  }

  const botao = (txt: string, on: boolean, onPress: () => void, key?: string, estreito?: boolean) => (
    <TouchableOpacity
      key={key ?? txt}
      style={[e.escolha, estreito && styles.estreito, on && e.escolhaOn]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
    >
      <Text style={e.escolhaTxt}>{txt}</Text>
    </TouchableOpacity>
  );

  return (
    <FolhaBase onFechar={onFechar}>
      <View style={e.linhaBotoes}>
        {(['nasceu', 'comprado'] as Origem[]).map(o => botao(t(`v2.novo.${o}`), origem === o, () => escolherOrigem(o), o))}
      </View>

      <Text style={e.rotulo}>{t('v2.novo.tag')}</Text>
      <BottomSheetTextInput
        style={styles.tag}
        value={brinco}
        onChangeText={v => { setBrinco(v); setErro(null); }}
        placeholder={t('v2.novo.tagDica')}
        placeholderTextColor={colors.text.placeholder}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={BRINCO_MAX}
        selectionColor={colors.brand.dark}
        accessibilityLabel={t('v2.novo.tag')}
      />

      <Text style={e.rotulo}>{t('v2.novo.sexo')}</Text>
      <View style={e.linhaBotoes}>
        {botao(t('v2.novo.femea'), sexo === 'F', () => { setSexo('F'); setErro(null); })}
        {botao(t('v2.novo.macho'), sexo === 'M', () => { setSexo('M'); setErro(null); })}
      </View>

      {origem === 'nasceu' && (
        <>
          <Text style={e.rotulo}>{t('v2.novo.mae')}</Text>
          {mae ? (
            <TouchableOpacity style={e.opcao} onPress={() => { setMae(null); setPai(null); }} accessibilityRole="button">
              <Text style={e.opcaoTxt}>{mae.brinco}</Text>
              <Text style={e.opcaoFim}>{t('v2.novo.escolher')} ›</Text>
            </TouchableOpacity>
          ) : (
            <>
              <BottomSheetTextInput
                style={e.input}
                value={maeTxt}
                onChangeText={buscarMae}
                placeholder={t('v2.novo.buscarMae')}
                placeholderTextColor={colors.text.placeholder}
                autoCapitalize="characters"
                autoCorrect={false}
              />
              {maesAchadas.length === 0 && maeTxt.trim() ? <Text style={styles.vazio}>{t('v2.novo.semFemea')}</Text> : null}
              {maesAchadas.slice(0, 5).map(a => (
                <TouchableOpacity key={a.id} style={[e.opcao, styles.mt]} onPress={() => escolherMae(a)} accessibilityRole="button">
                  <Text style={e.opcaoTxt}>{a.brinco}{a.nome ? ` · ${a.nome}` : ''}</Text>
                  <Text style={e.opcaoFim}>›</Text>
                </TouchableOpacity>
              ))}
            </>
          )}
          {mae ? (
            <LinhaOpcional
              rotulo={t('v2.novo.pai')}
              valor={pai ? pai.brinco : t('v2.novo.semPai')}
              apagado={!pai}
              onPress={() => setPai(null)}
            />
          ) : null}
        </>
      )}

      {origem === 'comprado' && (
        <>
          <Text style={e.rotulo}>{t('v2.novo.maturidade')}</Text>
          <View style={e.linhaBotoes}>
            {MATURIDADES.map(m => botao(t(`maturity.${m}`), maturidade === m, () => setMaturidade(m), m))}
          </View>
        </>
      )}

      <Text style={e.rotulo}>{t('v2.novo.raca')}</Text>
      <View style={e.linhaBotoes}>
        {chips.map(r => botao(r.nome, idRaca === r.idRaca, () => setIdRaca(idRaca === r.idRaca ? null : r.idRaca), r.idRaca))}
        {!todasRacas && racas.length > chips.length ? botao(t('v2.novo.verTodas'), false, () => setTodasRacas(true), 'todas') : null}
      </View>
      {idRaca && !chips.length ? <Text style={styles.vazio}>{racaNome(idRaca)}</Text> : null}

      <LinhaOpcional
        rotulo={t('v2.novo.nascimento')}
        valor={
          nascimento
            ? dayjs(nascimento).isSame(new Date(), 'day') ? t('v2.novo.hoje') : dayjs(nascimento).format('DD/MM/YYYY')
            : t('v2.novo.escolher')
        }
        apagado={!nascimento}
        onPress={() => setPickerAberto(true)}
      />

      <LinhaOpcional
        rotulo={t(origem === 'nasceu' ? 'v2.novo.nomePeso' : 'v2.novo.nomeChipPaiMae')}
        valor=""
        apagado
        onPress={() => setExtrasAbertos(v => !v)}
      />
      {extrasAbertos && (
        <View style={styles.extras}>
          <RolarAoAbrir />
          <BottomSheetTextInput style={e.input} value={nome} onChangeText={setNome} maxLength={NOME_MAX} placeholder={t('v2.novo.nome')} placeholderTextColor={colors.text.placeholder} />
          {origem === 'nasceu' ? (
            <>
              <BottomSheetTextInput
                style={e.input}
                value={pesoNascer}
                onChangeText={v => { setPesoNascer(v); setErro(null); }}
                placeholder={t('v2.novo.pesoNascer')}
                placeholderTextColor={colors.text.placeholder}
                keyboardType="decimal-pad"
                maxLength={7}
              />
              {pesoNascer.trim() ? (
                <>
                  <Text style={e.opcaoSub}>{t('v2.escore')}</Text>
                  <View style={e.linhaBotoes}>
                    {ESCORES.map(n =>
                      botao(String(n), escoreNascer === n, () => { setEscoreNascer(escoreNascer === n ? null : n); setErro(null); }, `escore-${n}`, true),
                    )}
                  </View>
                </>
              ) : null}
            </>
          ) : (
            <>
              <View style={styles.chip}>
                <BottomSheetTextInput style={[e.input, e.metade]} value={microchip} onChangeText={setMicrochip} placeholder={t('v2.novo.microchip')} placeholderTextColor={colors.text.placeholder} autoCapitalize="characters" />
                <TouchableOpacity style={styles.ler} onPress={lerChip} accessibilityRole="button">
                  <Text style={e.escolhaTxt}>{t('v2.novo.ler')}</Text>
                </TouchableOpacity>
              </View>
              <BottomSheetTextInput style={e.input} value={brincoPai} onChangeText={setBrincoPai} placeholder={t('v2.novo.brincoPai')} placeholderTextColor={colors.text.placeholder} autoCapitalize="characters" />
              <BottomSheetTextInput style={e.input} value={brincoMae} onChangeText={setBrincoMae} placeholder={t('v2.novo.brincoMae')} placeholderTextColor={colors.text.placeholder} autoCapitalize="characters" />
            </>
          )}
        </View>
      )}

      {erro ? <Text style={s.erro}>{erro}</Text> : null}
      <TouchableOpacity style={[s.botao, salvando && s.botaoOff]} onPress={salvar} disabled={salvando} accessibilityRole="button">
        <Text style={s.botaoTxt}>
          {salvando ? t('v2.novo.salvando') : brinco.trim() ? t('v2.novo.salvar', { tag: brinco.trim() }) : t('v2.novo.salvarSemTag')}
        </Text>
      </TouchableOpacity>

      <DatePickerModal
        visible={pickerAberto}
        date={nascimento ?? undefined}
        maxDate={new Date()}
        onClose={() => setPickerAberto(false)}
        onSelectDate={iso => setNascimento(dayjs(iso).isAfter(dayjs(), 'day') ? dayjs().format('YYYY-MM-DD') : dayjs(iso).format('YYYY-MM-DD'))}
      />
    </FolhaBase>
  );
};

const styles = StyleSheet.create({
  tag: {
    minHeight: 64,
    borderBottomWidth: 2,
    borderBottomColor: colors.brand.primary,
    fontSize: 34,
    fontWeight: '800',
    color: colors.text.accent,
    textAlign: 'center',
    marginHorizontal: 22,
    paddingVertical: 4,
  },
  vazio: { fontSize: 14, color: colors.text.muted, marginTop: 6 },
  mt: { marginTop: 8 },
  // cinco escores cabem numa linha
  estreito: { minWidth: 48 },
  extras: { gap: 8, marginBottom: 6 },
  chip: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  ler: {
    minHeight: 48,
    minWidth: 88,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors.border.default,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
