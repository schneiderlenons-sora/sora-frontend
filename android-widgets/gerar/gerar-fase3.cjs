// Gera os recursos da fase 3 dos widgets Android ("Hoje" e "Hábitos"):
// ícones (traço do Lucide, como na fase 2), cores por tema, layouts e o
// registro de cada widget. Uso: node android-widgets/gerar/gerar-fase3.cjs
//
// Tudo em arquivos NOVOS (widget_dia_*, widget_hoje*, widget_habitos*): nada da
// fase 2 é reescrito.
const fs = require('fs');
const path = require('path');
const res = process.argv[2] || path.join(__dirname, '..', 'src', 'main', 'res');
const escrever = (pasta, nome, xml) => {
  fs.mkdirSync(path.join(res, pasta), { recursive: true });
  fs.writeFileSync(path.join(res, pasta, nome), xml);
};

// ── Ícones (os mesmos que o iPhone desenha com SF Symbols) ───────────────────
const ICONES = {
  agenda: ['M8,2v4', 'M16,2v4', 'M5,4h14a2,2 0,0 1,2 2v14a2,2 0,0 1,-2 2H5a2,2 0,0 1,-2 -2V6a2,2 0,0 1,2 -2z', 'M3,10h18'],
  presente: ['M4,8h16a1,1 0,0 1,1 1v2a1,1 0,0 1,-1 1H4a1,1 0,0 1,-1 -1V9a1,1 0,0 1,1 -1z', 'M12,8v13',
    'M19,12v7a2,2 0,0 1,-2 2H7a2,2 0,0 1,-2 -2v-7', 'M7.5,8a2.5,2.5 0,0 1,0 -5A4.8,8 0,0 1,12 8a4.8,8 0,0 1,4.5 -5a2.5,2.5 0,0 1,0 5'],
  consulta: ['M11,2v2', 'M5,2v2', 'M5,3H4a2,2 0,0 0,-2 2v4a6,6 0,0 0,12 0V5a2,2 0,0 0,-2 -2h-1', 'M8,15a6,6 0,0 0,12 0v-3',
    'M18,10a2,2 0,1 0,4 0a2,2 0,1 0,-4 0'],
  manutencao: ['M14.7,6.3a1,1 0,0 0,0 1.4l1.6,1.6a1,1 0,0 0,1.4 0l3.77,-3.77a6,6 0,0 1,-7.94 7.94l-6.91,6.91a2.12,2.12 0,0 1,-3 -3l6.91,-6.91a6,6 0,0 1,7.94 -7.94l-3.76,3.76z'],
  tarefa: ['M3,17l2,2l4,-4', 'M3,7l2,2l4,-4', 'M13,6h8', 'M13,12h8', 'M13,18h8'],
  fixa: ['M17,2l4,4l-4,4', 'M3,11v-1a4,4 0,0 1,4 -4h14', 'M7,22l-4,-4l4,-4', 'M21,13v1a4,4 0,0 1,-4 4H3'],
  divida: ['M3,22h18', 'M6,18v-7', 'M10,18v-7', 'M14,18v-7', 'M18,18v-7', 'M12,2l8,5H4z'],
  cartao: ['M4,5h16a2,2 0,0 1,2 2v10a2,2 0,0 1,-2 2H4a2,2 0,0 1,-2 -2V7a2,2 0,0 1,2 -2z', 'M2,10h20'],
  documento: ['M15,2H6a2,2 0,0 0,-2 2v16a2,2 0,0 0,2 2h12a2,2 0,0 0,2 -2V7z', 'M14,2v4a2,2 0,0 0,2 2h4', 'M16,13H8', 'M16,17H8'],
  maleta: ['M16,20V4a2,2 0,0 0,-2 -2h-4a2,2 0,0 0,-2 2v16', 'M4,6h16a2,2 0,0 1,2 2v10a2,2 0,0 1,-2 2H4a2,2 0,0 1,-2 -2V8a2,2 0,0 1,2 -2z'],
  pessoas: ['M16,21v-2a4,4 0,0 0,-4 -4H6a4,4 0,0 0,-4 4v2', 'M5,7a4,4 0,1 0,8 0a4,4 0,1 0,-8 0', 'M22,21v-2a4,4 0,0 0,-3 -3.87', 'M16,3.13a4,4 0,0 1,0 7.75'],
  sol: ['M8,12a4,4 0,1 0,8 0a4,4 0,1 0,-8 0', 'M12,2v2', 'M12,20v2', 'M4.93,4.93l1.41,1.41', 'M17.66,17.66l1.41,1.41',
    'M2,12h2', 'M20,12h2', 'M6.34,17.66l-1.41,1.41', 'M19.07,4.93l-1.41,1.41'],
  check: ['M5,12.5l4.5,4.5L19,7.5'],
};

function vetor(caminhos, cor, traco = 2) {
  const p = caminhos.map((d) =>
    `    <path android:pathData="${d}" android:strokeColor="${cor.startsWith('#') ? cor : '@color/' + cor}" android:strokeWidth="${traco}"\n` +
    `        android:strokeLineCap="round" android:strokeLineJoin="round" android:fillColor="#00000000" />`).join('\n');
  return `<?xml version="1.0" encoding="utf-8"?>\n<!-- Gerado por gerar-fase3.cjs (traço do Lucide). -->\n` +
    `<vector xmlns:android="http://schemas.android.com/apk/res/android"\n` +
    `    android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">\n${p}\n</vector>\n`;
}
const forma = (cor, raio) => `<?xml version="1.0" encoding="utf-8"?>\n<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">\n` +
  `    <solid android:color="@color/${cor}" />\n    <corners android:radius="${raio}" />\n</shape>\n`;

// tipo do item (servidor) → ícone e cor. Contas ficam em âmbar, como no iPhone.
const DESENHOS = {
  widget_dia_agenda: vetor(ICONES.agenda, 'widget_ic_violeta'),
  widget_dia_presente: vetor(ICONES.presente, 'widget_ic_rosa'),
  widget_dia_consulta: vetor(ICONES.consulta, 'widget_ic_teal'),
  widget_dia_manutencao: vetor(ICONES.manutencao, 'widget_ic_teal'),
  widget_dia_tarefa: vetor(ICONES.tarefa, 'widget_ic_azul'),
  widget_dia_fixa: vetor(ICONES.fixa, 'widget_ic_ambar'),
  widget_dia_divida: vetor(ICONES.divida, 'widget_ic_ambar'),
  widget_dia_cartao: vetor(ICONES.cartao, 'widget_ic_ambar'),
  widget_dia_documento: vetor(ICONES.documento, 'widget_ic_ambar'),
  widget_dia_maleta: vetor(ICONES.maleta, 'widget_ic_ambar'),
  widget_dia_pessoas: vetor(ICONES.pessoas, 'widget_ic_ambar'),
  widget_dia_sol: vetor(ICONES.sol, 'widget_verde_marca', 2.2),
  // Check branco sobre o círculo pintado com a cor do hábito.
  widget_dia_check_branco: vetor(ICONES.check, '#FFFFFFFF', 3),
  widget_tile_rosa: forma('widget_tile_rosa', '9dp'),
  // Círculo do hábito: o aro (por fazer) e o cheio (feito, pintado pela cor do hábito).
  widget_dia_aro: `<?xml version="1.0" encoding="utf-8"?>\n<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="oval">\n` +
    `    <stroke android:width="1.8dp" android:color="@color/widget_habito_aro" />\n</shape>\n`,
  widget_dia_cheio: `<?xml version="1.0" encoding="utf-8"?>\n<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="oval">\n` +
    `    <solid android:color="#FFFFFFFF" />\n</shape>\n`,
};
for (const [nome, xml] of Object.entries(DESENHOS)) escrever('drawable', nome + '.xml', xml);

// ── Cores novas (claro / escuro) ─────────────────────────────────────────────
const cores = (pares) => `<?xml version="1.0" encoding="utf-8"?>\n<!-- Fase 3 (gerar-fase3.cjs). -->\n<resources>\n` +
  Object.entries(pares).map(([n, c]) => `    <color name="${n}">${c}</color>`).join('\n') + '\n</resources>\n';
escrever('values', 'widget_cores_dia.xml', cores({ widget_ic_rosa: '#BE185D', widget_tile_rosa: '#24BE185D', widget_habito_aro: '#47171D19' }));
escrever('values-night', 'widget_cores_dia.xml', cores({ widget_ic_rosa: '#F9A8D4', widget_tile_rosa: '#24F9A8D4', widget_habito_aro: '#52E0E6DF' }));

// ── Textos ───────────────────────────────────────────────────────────────────
escrever('values', 'widget_textos_dia.xml', `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <!-- Fase 3: Hoje e Hábitos -->
    <string name="widget_hoje_nome">Hoje</string>
    <string name="widget_hoje_descricao">Compromissos, tarefas e contas de hoje, como no resumo da manhã.</string>
    <string name="widget_hoje_vazio">Nada marcado para hoje</string>
    <string name="widget_hoje_vazio_sub">Compromissos, tarefas e contas aparecem aqui.</string>
    <string name="widget_habitos_nome">Hábitos</string>
    <string name="widget_habitos_descricao">Os hábitos de hoje. Toque para marcar como feito.</string>
    <string name="widget_habitos_vazio">Nenhum hábito para hoje</string>
    <string name="widget_habitos_vazio_sub">Crie hábitos na aba Hábitos da ForSora.</string>
    <string name="widget_habitos_contagem">%1$d/%2$d</string>
    <string name="widget_habito_marcar">%1$s. Toque para marcar como feito.</string>
    <string name="widget_habito_desmarcar">%1$s, feito. Toque para desmarcar.</string>
</resources>
`);

// ── Layouts ──────────────────────────────────────────────────────────────────
const ind = (n) => ' '.repeat(n);
const MAX_HOJE = 7;
const MAX_HABITOS = 6;

const linhaHoje = (i) => `
${ind(8)}<LinearLayout
${ind(12)}android:id="@+id/widget_hoje_linha${i}"
${ind(12)}android:layout_width="match_parent"
${ind(12)}android:layout_height="30dp"
${ind(12)}android:gravity="center_vertical"
${ind(12)}android:orientation="horizontal"
${ind(12)}android:visibility="gone">

${ind(12)}<ImageView
${ind(16)}android:id="@+id/widget_hoje_icone${i}"
${ind(16)}android:layout_width="24dp"
${ind(16)}android:layout_height="24dp"
${ind(16)}android:importantForAccessibility="no"
${ind(16)}android:padding="5.5dp" />

${ind(12)}<TextView
${ind(16)}android:id="@+id/widget_hoje_titulo${i}"
${ind(16)}android:layout_width="0dp"
${ind(16)}android:layout_height="wrap_content"
${ind(16)}android:layout_marginStart="9dp"
${ind(16)}android:layout_weight="1"
${ind(16)}android:ellipsize="end"
${ind(16)}android:fontFamily="sans-serif-medium"
${ind(16)}android:includeFontPadding="false"
${ind(16)}android:maxLines="1"
${ind(16)}android:textColor="@color/widget_texto"
${ind(16)}android:textSize="13.5sp" />

${ind(12)}<TextView
${ind(16)}android:id="@+id/widget_hoje_direita${i}"
${ind(16)}android:layout_width="wrap_content"
${ind(16)}android:layout_height="wrap_content"
${ind(16)}android:layout_marginStart="8dp"
${ind(16)}android:fontFamily="sans-serif-medium"
${ind(16)}android:fontFeatureSettings="tnum"
${ind(16)}android:includeFontPadding="false"
${ind(16)}android:maxLines="1"
${ind(16)}android:textColor="@color/widget_texto"
${ind(16)}android:textSize="12.5sp" />
${ind(8)}</LinearLayout>`;

escrever('layout', 'widget_hoje.xml', `<?xml version="1.0" encoding="utf-8"?>
<!-- "Hoje" (4x2, cresce até 4x4). GERADO por android-widgets/gerar/gerar-fase3.cjs.
     O dia por extenso, e até ${MAX_HOJE} linhas: as que cabem na altura do widget aparecem. -->
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_hoje_raiz"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/widget_fundo"
    android:clipToOutline="true"
    android:orientation="vertical"
    android:padding="16dp">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:gravity="center_vertical"
        android:orientation="horizontal">

        <TextView
            android:id="@+id/widget_hoje_dia"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:ellipsize="end"
            android:fontFamily="sans-serif"
            android:includeFontPadding="false"
            android:maxLines="1"
            android:textColor="@color/widget_texto"
            android:textSize="15sp"
            android:textStyle="bold" />

        <TextView
            android:id="@+id/widget_hoje_offline"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginEnd="6dp"
            android:fontFamily="sans-serif-medium"
            android:includeFontPadding="false"
            android:textColor="@color/widget_texto2"
            android:textSize="11sp"
            android:visibility="gone" />

        <ImageView
            android:layout_width="16dp"
            android:layout_height="16dp"
            android:importantForAccessibility="no"
            android:src="@drawable/widget_marca" />
    </LinearLayout>

    <LinearLayout
        android:id="@+id/widget_hoje_vazio"
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_weight="1"
        android:gravity="center_vertical"
        android:orientation="horizontal"
        android:visibility="gone">

        <ImageView
            android:layout_width="24dp"
            android:layout_height="24dp"
            android:importantForAccessibility="no"
            android:src="@drawable/widget_dia_sol" />

        <LinearLayout
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_marginStart="10dp"
            android:layout_weight="1"
            android:orientation="vertical">

            <TextView
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:fontFamily="sans-serif-medium"
                android:includeFontPadding="false"
                android:text="@string/widget_hoje_vazio"
                android:textColor="@color/widget_texto"
                android:textSize="14sp" />

            <TextView
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:layout_marginTop="3dp"
                android:includeFontPadding="false"
                android:text="@string/widget_hoje_vazio_sub"
                android:textColor="@color/widget_texto2"
                android:textSize="12sp" />
        </LinearLayout>
    </LinearLayout>

    <LinearLayout
        android:id="@+id/widget_hoje_lista"
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_marginTop="8dp"
        android:layout_weight="1"
        android:orientation="vertical">
${Array.from({ length: MAX_HOJE }, (_, i) => linhaHoje(i)).join('\n')}

        <TextView
            android:id="@+id/widget_hoje_mais"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginStart="33dp"
            android:layout_marginTop="2dp"
            android:fontFamily="sans-serif-medium"
            android:includeFontPadding="false"
            android:textColor="@color/widget_texto2"
            android:textSize="11.5sp"
            android:visibility="gone" />
    </LinearLayout>
</LinearLayout>
`);

const linhaHabito = (i) => `
${ind(8)}<LinearLayout
${ind(12)}android:id="@+id/widget_habito_linha${i}"
${ind(12)}android:layout_width="match_parent"
${ind(12)}android:layout_height="32dp"
${ind(12)}android:gravity="center_vertical"
${ind(12)}android:orientation="horizontal"
${ind(12)}android:visibility="gone">

${ind(12)}<FrameLayout
${ind(16)}android:layout_width="22dp"
${ind(16)}android:layout_height="22dp">

${ind(16)}<ImageView
${ind(20)}android:id="@+id/widget_habito_circulo${i}"
${ind(20)}android:layout_width="match_parent"
${ind(20)}android:layout_height="match_parent"
${ind(20)}android:importantForAccessibility="no"
${ind(20)}android:src="@drawable/widget_dia_aro" />

${ind(16)}<ImageView
${ind(20)}android:id="@+id/widget_habito_check${i}"
${ind(20)}android:layout_width="match_parent"
${ind(20)}android:layout_height="match_parent"
${ind(20)}android:importantForAccessibility="no"
${ind(20)}android:padding="4dp"
${ind(20)}android:src="@drawable/widget_dia_check_branco"
${ind(20)}android:visibility="gone" />
${ind(12)}</FrameLayout>

${ind(12)}<TextView
${ind(16)}android:id="@+id/widget_habito_emoji${i}"
${ind(16)}android:layout_width="wrap_content"
${ind(16)}android:layout_height="wrap_content"
${ind(16)}android:layout_marginStart="8dp"
${ind(16)}android:importantForAccessibility="no"
${ind(16)}android:includeFontPadding="false"
${ind(16)}android:textSize="14sp" />

${ind(12)}<TextView
${ind(16)}android:id="@+id/widget_habito_nome${i}"
${ind(16)}android:layout_width="0dp"
${ind(16)}android:layout_height="wrap_content"
${ind(16)}android:layout_marginStart="7dp"
${ind(16)}android:layout_weight="1"
${ind(16)}android:ellipsize="end"
${ind(16)}android:fontFamily="sans-serif-medium"
${ind(16)}android:includeFontPadding="false"
${ind(16)}android:maxLines="1"
${ind(16)}android:textColor="@color/widget_texto"
${ind(16)}android:textSize="13sp" />
${ind(8)}</LinearLayout>`;

escrever('layout', 'widget_habitos.xml', `<?xml version="1.0" encoding="utf-8"?>
<!-- "Hábitos" (2x2, cresce). GERADO por android-widgets/gerar/gerar-fase3.cjs.
     O anel do dia no cabeçalho e até ${MAX_HABITOS} linhas; o toque na linha marca o hábito. -->
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_habitos_raiz"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/widget_fundo"
    android:clipToOutline="true"
    android:orientation="vertical"
    android:padding="14dp">

    <LinearLayout
        android:id="@+id/widget_habitos_cabecalho"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:gravity="center_vertical"
        android:orientation="horizontal">

        <ImageView
            android:id="@+id/widget_habitos_anel"
            android:layout_width="22dp"
            android:layout_height="22dp"
            android:importantForAccessibility="no" />

        <TextView
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_marginStart="8dp"
            android:layout_weight="1"
            android:fontFamily="sans-serif-medium"
            android:includeFontPadding="false"
            android:maxLines="1"
            android:text="@string/widget_habitos_nome"
            android:textColor="@color/widget_texto2"
            android:textSize="13sp" />

        <TextView
            android:id="@+id/widget_habitos_contagem"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:fontFamily="sans-serif"
            android:fontFeatureSettings="tnum"
            android:includeFontPadding="false"
            android:textColor="@color/widget_texto"
            android:textSize="13sp"
            android:textStyle="bold" />
    </LinearLayout>

    <LinearLayout
        android:id="@+id/widget_habitos_vazio"
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_weight="1"
        android:gravity="center_vertical"
        android:orientation="vertical"
        android:visibility="gone">

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:fontFamily="sans-serif-medium"
            android:includeFontPadding="false"
            android:text="@string/widget_habitos_vazio"
            android:textColor="@color/widget_texto"
            android:textSize="13.5sp" />

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginTop="3dp"
            android:includeFontPadding="false"
            android:text="@string/widget_habitos_vazio_sub"
            android:textColor="@color/widget_texto2"
            android:textSize="11.5sp" />
    </LinearLayout>

    <LinearLayout
        android:id="@+id/widget_habitos_lista"
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_marginTop="6dp"
        android:layout_weight="1"
        android:orientation="vertical">
${Array.from({ length: MAX_HABITOS }, (_, i) => linhaHabito(i)).join('\n')}

        <TextView
            android:id="@+id/widget_habitos_mais"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginStart="30dp"
            android:fontFamily="sans-serif-medium"
            android:includeFontPadding="false"
            android:textColor="@color/widget_texto2"
            android:textSize="11sp"
            android:visibility="gone" />
    </LinearLayout>
</LinearLayout>
`);

// ── Registro de cada widget ──────────────────────────────────────────────────
escrever('xml', 'widget_hoje_info.xml', `<?xml version="1.0" encoding="utf-8"?>
<!-- Registro do widget "Hoje" (gerado por gerar-fase3.cjs). -->
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:configure="com.forsora.app.widget.WidgetOpcoesActivity"
    android:description="@string/widget_hoje_descricao"
    android:initialLayout="@layout/widget_hoje"
    android:minWidth="250dp"
    android:minHeight="110dp"
    android:minResizeWidth="180dp"
    android:minResizeHeight="110dp"
    android:resizeMode="horizontal|vertical"
    android:targetCellWidth="4"
    android:targetCellHeight="2"
    android:updatePeriodMillis="3600000"
    android:widgetFeatures="reconfigurable|configuration_optional"
    android:widgetCategory="home_screen" />
`);
escrever('xml', 'widget_habitos_info.xml', `<?xml version="1.0" encoding="utf-8"?>
<!-- Registro do widget "Hábitos" (gerado por gerar-fase3.cjs). -->
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:description="@string/widget_habitos_descricao"
    android:initialLayout="@layout/widget_habitos"
    android:minWidth="110dp"
    android:minHeight="110dp"
    android:minResizeWidth="110dp"
    android:minResizeHeight="110dp"
    android:resizeMode="horizontal|vertical"
    android:targetCellWidth="2"
    android:targetCellHeight="2"
    android:updatePeriodMillis="3600000"
    android:widgetCategory="home_screen" />
`);

console.log('fase 3:', Object.keys(DESENHOS).length, 'desenhos, 2 layouts, 2 registros, cores e textos');
