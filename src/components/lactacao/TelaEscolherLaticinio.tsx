import React, { useMemo, useState } from 'react';
import { FlatList, Modal, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconeBusca, IconeVoltar } from '../../icons/linha';
import { colors } from '../../styles/colors';
import type { Industria } from '../../services/lactacaoService';
import { escolherLaticiniosVisiveis, type UsoLaticinio } from '../../services/coletaService';
import { diaLocal } from '../../utils/lactacaoRegras';

type Props = {
  industrias: Industria[];
  usos: UsoLaticinio[];
  marcado: string | null;
  onEscolher: (id: string) => void;
  onVoltar: () => void;
};

type Item = { tipo: 'titulo'; chave: string; texto: string } | { tipo: 'linha'; chave: string; ind: Industria };

const iniciais = (nome: string): string =>
  nome.trim().split(/\s+/).slice(0, 2).map((p) => p.charAt(0)).join('').toUpperCase();

const semAcento = (v: string) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Tela inteira, como escolher um contato: busca, "Mais usados" e "Todos, de A a Z". */
export const TelaEscolherLaticinio: React.FC<Props> = ({ industrias, usos, marcado, onEscolher, onVoltar }) => {
  const { t } = useTranslation('lactacao');
  const [busca, setBusca] = useState('');
  // Modal com barra de status transparente: o topo desce o tamanho da barra.
  const insets = useSafeAreaInsets();

  const ultima = useMemo(() => new Map(usos.map((u) => [u.idIndustria, u.ultimaColeta])), [usos]);

  const itens = useMemo<Item[]>(() => {
    const filtro = semAcento(busca.trim());
    const bate = (i: Industria) => !filtro || semAcento(i.nome).includes(filtro);
    const maisUsados = escolherLaticiniosVisiveis(industrias, usos).visiveis.filter(bate);
    const todos = [...industrias].filter(bate).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    const out: Item[] = [];
    if (maisUsados.length > 0) {
      out.push({ tipo: 'titulo', chave: 't-mais', texto: t('v2.laticinio.maisUsados') });
      maisUsados.forEach((ind) => out.push({ tipo: 'linha', chave: `m-${ind.id_industria}`, ind }));
    }
    if (todos.length > 0) {
      out.push({ tipo: 'titulo', chave: 't-todos', texto: t('v2.laticinio.todos') });
      todos.forEach((ind) => out.push({ tipo: 'linha', chave: `a-${ind.id_industria}`, ind }));
    }
    return out;
  }, [industrias, usos, busca, t]);

  const quando = (id: string) => {
    const u = ultima.get(id);
    return u ? t('v2.laticinio.ultima', { data: dayjs(diaLocal(u)).format('DD/MM') }) : t('v2.laticinio.nunca');
  };

  return (
    <Modal visible animationType="slide" onRequestClose={onVoltar} statusBarTranslucent>
      <View style={styles.tela}>
        <View style={[styles.topo, { paddingTop: insets.top + 8 }]}>
          <TouchableOpacity
            style={styles.voltar}
            onPress={onVoltar}
            accessibilityRole="button"
            accessibilityLabel={t('v2.laticinio.voltar')}
          >
            <IconeVoltar tamanho={24} cor={colors.text.accent} />
          </TouchableOpacity>
          <Text style={styles.titulo}>{t('v2.laticinio.titulo')}</Text>
        </View>

        <View style={styles.busca}>
          <IconeBusca tamanho={20} cor={colors.text.muted} />
          <TextInput
            style={styles.buscaInput}
            value={busca}
            onChangeText={setBusca}
            placeholder={t('v2.laticinio.buscar')}
            placeholderTextColor={colors.text.placeholder}
            autoCorrect={false}
          />
        </View>

        <FlatList
          data={itens}
          keyExtractor={(i) => i.chave}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<Text style={styles.vazio}>{t('v2.laticinio.nenhum')}</Text>}
          renderItem={({ item }) => {
            if (item.tipo === 'titulo') return <Text style={styles.secao}>{item.texto}</Text>;
            const on = item.ind.id_industria === marcado;
            return (
              <TouchableOpacity
                style={[styles.linha, on && styles.linhaOn]}
                onPress={() => onEscolher(item.ind.id_industria)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
              >
                <View style={styles.bolinha}>
                  <Text style={styles.bolinhaTxt}>{iniciais(item.ind.nome)}</Text>
                </View>
                <View style={styles.linhaTxt}>
                  <Text style={styles.nome} numberOfLines={1}>{item.ind.nome}</Text>
                  <Text style={styles.sub}>{quando(item.ind.id_industria)}</Text>
                </View>
                <View style={[styles.radio, on && styles.radioOn]} />
              </TouchableOpacity>
            );
          }}
        />
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.white },
  topo: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.border.default,
  },
  voltar: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  titulo: { fontSize: 18, fontWeight: '800', color: colors.text.accent, marginLeft: 4 },
  busca: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    margin: 12,
    paddingHorizontal: 12,
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: colors.bg.input,
  },
  buscaInput: { flex: 1, fontSize: 16, color: colors.text.accent, minHeight: 48 },
  secao: { fontSize: 13, fontWeight: '800', color: colors.text.muted, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 4 },
  linha: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  linhaOn: { backgroundColor: colors.brand.warningFade },
  bolinha: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: colors.text.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bolinhaTxt: { fontSize: 14, fontWeight: '800', color: colors.text.accent },
  linhaTxt: { flex: 1 },
  nome: { fontSize: 16, fontWeight: '700', color: colors.text.accent },
  sub: { fontSize: 13, color: colors.text.muted, marginTop: 1 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.border.light },
  radioOn: { borderColor: colors.text.accent, backgroundColor: colors.brand.primary },
  vazio: { textAlign: 'center', fontSize: 15, color: colors.text.muted, marginTop: 30 },
});
