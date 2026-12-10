// Gera os recursos da fase 4 dos widgets Android ("Mês em resumo" e "Meta"):
// ícones, barras, cores por tema, textos, layouts e o registro de cada widget.
// Uso: node android-widgets/gerar/gerar-fase4.cjs
//
// Tudo em arquivos NOVOS (widget_mes*, widget_meta*, widget_barra_*,
// widget_*_fase4): nada das fases 2 e 3 é reescrito.
// Tela bloqueada e Central de Controle são só do iPhone (o Android não tem os dois).
// ⚠️ Espaçador é FrameLayout, nunca <View>: widget só aceita alguns tipos de
// view e o lint do Gradle (RemoteViewLayout) recusa o resto.
const fs = require('fs');
const path = require('path');
const res = process.argv[2] || path.join(__dirname, '..', 'src', 'main', 'res');
const escrever = (pasta, nome, xml) => {
  fs.mkdirSync(path.join(res, pasta), { recursive: true });
  fs.writeFileSync(path.join(res, pasta, nome), xml);
};

// ── Ícones (traço do Lucide, como nas fases 2 e 3) ───────────────────────────
function vetor(caminhos, cor, traco = 2) {
  const p = caminhos.map((d) =>
    `    <path android:pathData="${d}" android:strokeColor="@color/${cor}" android:strokeWidth="${traco}"\n` +
    `        android:strokeLineCap="round" android:strokeLineJoin="round" android:fillColor="#00000000" />`).join('\n');
  return `<?xml version="1.0" encoding="utf-8"?>\n<!-- Gerado por gerar-fase4.cjs (traço do Lucide). -->\n` +
    `<vector xmlns:android="http://schemas.android.com/apk/res/android"\n` +
    `    android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">\n${p}\n</vector>\n`;
}
escrever('drawable', 'widget_meta_alvo.xml', vetor([
  'M2,12a10,10 0,1 0,20 0a10,10 0,1 0,-20 0', 'M6,12a6,6 0,1 0,12 0a6,6 0,1 0,-12 0', 'M10,12a2,2 0,1 0,4 0a2,2 0,1 0,-4 0',
], 'widget_texto2'));
escrever('drawable', 'widget_meta_check.xml', vetor(['M5,12.5l4.5,4.5L19,7.5'], 'widget_status_verde', 3));

// Barras do "Mês": trilho + parte pintada. A ProgressBar muda o nível da
// camada `progress`; o `scale` mantém as pontas arredondadas.
const barra = (cor) => `<?xml version="1.0" encoding="utf-8"?>
<!-- Gerado por gerar-fase4.cjs. -->
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:id="@android:id/background">
        <shape android:shape="rectangle">
            <corners android:radius="4dp" />
            <solid android:color="@color/widget_barra_trilho" />
        </shape>
    </item>
    <item android:id="@android:id/progress">
        <scale android:scaleGravity="left" android:scaleWidth="100%">
            <shape android:shape="rectangle">
                <corners android:radius="4dp" />
                <solid android:color="@color/${cor}" />
            </shape>
        </scale>
    </item>
</layer-list>
`;
escrever('drawable', 'widget_barra_entrou.xml', barra('widget_verde_marca'));
escrever('drawable', 'widget_barra_saiu.xml', barra('widget_saiu'));

// ── Cores novas (claro / escuro) ─────────────────────────────────────────────
const cores = (pares) => `<?xml version="1.0" encoding="utf-8"?>\n<!-- Fase 4 (gerar-fase4.cjs). -->\n<resources>\n` +
  Object.entries(pares).map(([n, c]) => `    <color name="${n}">${c}</color>`).join('\n') + '\n</resources>\n';
escrever('values', 'widget_cores_fase4.xml', cores({ widget_barra_trilho: '#14171D19', widget_saiu: '#F08A8E' }));
escrever('values-night', 'widget_cores_fase4.xml', cores({ widget_barra_trilho: '#1FE0E6DF', widget_saiu: '#F08A8E' }));

// ── Textos ───────────────────────────────────────────────────────────────────
escrever('values', 'widget_textos_fase4.xml', `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <!-- Fase 4: Mês em resumo e Meta -->
    <string name="widget_mes_nome">Mês em resumo</string>
    <string name="widget_mes_descricao">Quanto entrou, quanto saiu e o saldo do mês.</string>
    <string name="widget_mes_titulo">Saldo do mês</string>
    <string name="widget_mes_entrou">Entrou</string>
    <string name="widget_mes_saiu">Saiu</string>
    <string name="widget_mes_desc">%1$s: %2$s. Entrou %3$s, saiu %4$s.</string>
    <string name="widget_mes_desc_oculto">%1$s, valores escondidos.</string>
    <string name="widget_meta_nome">Meta</string>
    <string name="widget_meta_descricao">Quanto já foi guardado para uma meta.</string>
    <string name="widget_meta_vazio">Nenhuma meta</string>
    <string name="widget_meta_vazio_sub">Crie uma meta na aba Metas da Sora.</string>
    <string name="widget_meta_desc">Meta %1$s, %2$s. %3$s.</string>
    <string name="widget_meta_alcancada">Meta %1$s alcançada.</string>
    <string name="widget_opcoes_meta">Meta</string>
    <string name="widget_opcoes_carregando_metas">Buscando suas metas…</string>
    <string name="widget_opcoes_sem_meta">Nenhuma meta criada na Sora.</string>
    <string name="widget_opcoes_conecte_meta">Conecte o widget na aba Widgets da Sora para escolher a meta.</string>
</resources>
`);

// ── Layouts ──────────────────────────────────────────────────────────────────
const linhaBarra = (nome, rotulo, desenho, margem) => `
    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="${margem}dp"
        android:orientation="horizontal">

        <TextView
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:fontFamily="sans-serif-medium"
            android:includeFontPadding="false"
            android:maxLines="1"
            android:text="@string/${rotulo}"
            android:textColor="@color/widget_texto2"
            android:textSize="11.5sp" />

        <TextView
            android:id="@+id/widget_mes_${nome}"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:fontFamily="sans-serif-medium"
            android:fontFeatureSettings="tnum"
            android:includeFontPadding="false"
            android:maxLines="1"
            android:textColor="@color/widget_texto"
            android:textSize="11.5sp" />
    </LinearLayout>

    <ProgressBar
        android:id="@+id/widget_mes_barra_${nome}"
        style="@android:style/Widget.ProgressBar.Horizontal"
        android:layout_width="match_parent"
        android:layout_height="7dp"
        android:layout_marginTop="4dp"
        android:indeterminate="false"
        android:max="1000"
        android:maxHeight="7dp"
        android:minHeight="7dp"
        android:progressDrawable="@drawable/${desenho}" />`;

escrever('layout', 'widget_mes.xml', `<?xml version="1.0" encoding="utf-8"?>
<!-- "Mês em resumo" (2x2). GERADO por android-widgets/gerar/gerar-fase4.cjs.
     Saldo do mês e as barras de entrou/saiu (a maior é a cheia). Números do dashboard. -->
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_mes_raiz"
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
            android:id="@+id/widget_mes_titulo"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:ellipsize="end"
            android:fontFamily="sans-serif-medium"
            android:includeFontPadding="false"
            android:maxLines="1"
            android:text="@string/widget_mes_titulo"
            android:textColor="@color/widget_texto2"
            android:textSize="13sp" />

        <ImageView
            android:layout_width="16dp"
            android:layout_height="16dp"
            android:importantForAccessibility="no"
            android:src="@drawable/widget_marca" />
    </LinearLayout>

    <!-- ⚠️ Altura fixa em sp + autoSize: o valor encolhe até caber (ver o do Cartão). -->
    <TextView
        android:id="@+id/widget_mes_saldo"
        android:layout_width="match_parent"
        android:layout_height="32sp"
        android:layout_marginTop="4dp"
        android:autoSizeMaxTextSize="26sp"
        android:autoSizeMinTextSize="11sp"
        android:autoSizeStepGranularity="1sp"
        android:autoSizeTextType="uniform"
        android:fontFamily="sans-serif"
        android:fontFeatureSettings="tnum"
        android:gravity="center_vertical"
        android:includeFontPadding="false"
        android:letterSpacing="-0.01"
        android:maxLines="1"
        android:textColor="@color/widget_texto"
        android:textSize="26sp"
        android:textStyle="bold" />

    <FrameLayout
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_weight="1" />
${linhaBarra('entrou', 'widget_mes_entrou', 'widget_barra_entrou', 0)}
${linhaBarra('saiu', 'widget_mes_saiu', 'widget_barra_saiu', 8)}
</LinearLayout>
`);

escrever('layout', 'widget_meta.xml', `<?xml version="1.0" encoding="utf-8"?>
<!-- "Meta" (2x2). GERADO por android-widgets/gerar/gerar-fase4.cjs.
     O anel (desenhado como imagem, igual em todo Android), o nome e quanto já foi guardado. -->
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_meta_raiz"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/widget_fundo"
    android:clipToOutline="true"
    android:gravity="center_horizontal"
    android:orientation="vertical"
    android:padding="16dp">

    <FrameLayout
        android:layout_width="72dp"
        android:layout_height="72dp">

        <ImageView
            android:id="@+id/widget_meta_anel"
            android:layout_width="match_parent"
            android:layout_height="match_parent"
            android:importantForAccessibility="no" />

        <TextView
            android:id="@+id/widget_meta_pct"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_gravity="center"
            android:fontFamily="sans-serif"
            android:fontFeatureSettings="tnum"
            android:includeFontPadding="false"
            android:maxLines="1"
            android:textColor="@color/widget_texto"
            android:textSize="18sp"
            android:textStyle="bold" />

        <ImageView
            android:id="@+id/widget_meta_check"
            android:layout_width="26dp"
            android:layout_height="26dp"
            android:layout_gravity="center"
            android:importantForAccessibility="no"
            android:src="@drawable/widget_meta_check"
            android:visibility="gone" />
    </FrameLayout>

    <FrameLayout
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_weight="1"
        android:minHeight="6dp" />

    <TextView
        android:id="@+id/widget_meta_titulo"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:ellipsize="end"
        android:fontFamily="sans-serif-medium"
        android:gravity="center_horizontal"
        android:includeFontPadding="false"
        android:maxLines="1"
        android:textColor="@color/widget_texto"
        android:textSize="13sp" />

    <TextView
        android:id="@+id/widget_meta_valor"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="3dp"
        android:ellipsize="end"
        android:fontFeatureSettings="tnum"
        android:gravity="center_horizontal"
        android:includeFontPadding="false"
        android:maxLines="1"
        android:textColor="@color/widget_texto2"
        android:textSize="11.5sp" />
</LinearLayout>
`);

// ── Registro de cada widget ──────────────────────────────────────────────────
const registro = (nome, rotulo) => `<?xml version="1.0" encoding="utf-8"?>
<!-- Registro do widget "${rotulo}" (gerado por gerar-fase4.cjs). -->
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:configure="com.forsora.app.widget.WidgetOpcoesActivity"
    android:description="@string/widget_${nome}_descricao"
    android:initialLayout="@layout/widget_${nome}"
    android:minWidth="110dp"
    android:minHeight="110dp"
    android:minResizeWidth="110dp"
    android:minResizeHeight="110dp"
    android:resizeMode="horizontal|vertical"
    android:targetCellWidth="2"
    android:targetCellHeight="2"
    android:updatePeriodMillis="3600000"
    android:widgetFeatures="reconfigurable|configuration_optional"
    android:widgetCategory="home_screen" />
`;
escrever('xml', 'widget_mes_info.xml', registro('mes', 'Mês em resumo'));
escrever('xml', 'widget_meta_info.xml', registro('meta', 'Meta'));

console.log('fase 4: 4 desenhos, 2 layouts, 2 registros, cores e textos');
