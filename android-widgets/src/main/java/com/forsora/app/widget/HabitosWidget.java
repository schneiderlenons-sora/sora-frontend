package com.forsora.app.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;

import com.forsora.app.R;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * "Habitos" (2x2, cresce): os habitos de hoje - a MESMA regra da aba Habitos
 * (servidor: widgetDia.js). O toque numa linha marca ou desmarca o habito SEM
 * abrir o app: o aviso volta pra esta classe (MARCAR), que troca o retrato na
 * hora, redesenha e so entao vai ao servidor.
 */
public class HabitosWidget extends AppWidgetProvider {

    static final String MARCAR = "com.forsora.app.widget.MARCAR_HABITO";

    private static final int[] LINHA = { R.id.widget_habito_linha0, R.id.widget_habito_linha1, R.id.widget_habito_linha2,
            R.id.widget_habito_linha3, R.id.widget_habito_linha4, R.id.widget_habito_linha5 };
    private static final int[] CIRCULO = { R.id.widget_habito_circulo0, R.id.widget_habito_circulo1, R.id.widget_habito_circulo2,
            R.id.widget_habito_circulo3, R.id.widget_habito_circulo4, R.id.widget_habito_circulo5 };
    private static final int[] CHECK = { R.id.widget_habito_check0, R.id.widget_habito_check1, R.id.widget_habito_check2,
            R.id.widget_habito_check3, R.id.widget_habito_check4, R.id.widget_habito_check5 };
    private static final int[] EMOJI = { R.id.widget_habito_emoji0, R.id.widget_habito_emoji1, R.id.widget_habito_emoji2,
            R.id.widget_habito_emoji3, R.id.widget_habito_emoji4, R.id.widget_habito_emoji5 };
    private static final int[] NOME = { R.id.widget_habito_nome0, R.id.widget_habito_nome1, R.id.widget_habito_nome2,
            R.id.widget_habito_nome3, R.id.widget_habito_nome4, R.id.widget_habito_nome5 };

    @Override
    public void onUpdate(final Context contexto, final AppWidgetManager gerente, final int[] ids) {
        final PendingResult pendente = goAsync();
        new Thread(() -> {
            try {
                Resumo.Situacao s = Dia.buscar(contexto, Dia.HABITOS);
                desenharTodos(contexto, gerente, ids, s);
            } finally {
                pendente.finish();
            }
        }).start();
    }

    @Override
    public void onReceive(final Context contexto, Intent intencao) {
        if (!MARCAR.equals(intencao.getAction())) {
            super.onReceive(contexto, intencao);
            return;
        }
        final String habitoId = intencao.getStringExtra("habito");
        final boolean feito = intencao.getBooleanExtra("feito", true);
        final String dia = intencao.getStringExtra("dia");
        // O receptor e exportado (o sistema exige); so vale o toque que leva o
        // segredo deste aparelho, que nenhum outro app conhece.
        if (habitoId == null || !segredo(contexto).equals(intencao.getStringExtra("segredo"))) return;
        final PendingResult pendente = goAsync();
        new Thread(() -> {
            try {
                AppWidgetManager gerente = AppWidgetManager.getInstance(contexto);
                int[] ids = gerente.getAppWidgetIds(new ComponentName(contexto, HabitosWidget.class));
                // 1) Na hora: o retrato guardado ja com o habito trocado.
                String antes = Dia.marcarLocal(contexto, habitoId, feito);
                desenharTodos(contexto, gerente, ids, guardadoOk(contexto));
                // 2) O servidor confirma (ou desfaz) e redesenha com a resposta dele.
                Dia.marcar(contexto, habitoId, feito, dia, antes);
                desenharTodos(contexto, gerente, ids, guardadoOk(contexto));
            } finally {
                pendente.finish();
            }
        }).start();
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager gerente, int id, Bundle opcoes) {
        onUpdate(c, gerente, new int[] { id });
    }

    private static Resumo.Situacao guardadoOk(Context c) {
        JSONObject g = Dia.guardado(c, Dia.HABITOS);
        return g != null ? new Resumo.Situacao(Resumo.Tipo.OK, g, System.currentTimeMillis(), false)
                : new Resumo.Situacao(Resumo.Tipo.INDISPONIVEL, null, 0, false);
    }

    private static void desenharTodos(Context c, AppWidgetManager gerente, int[] ids, Resumo.Situacao s) {
        if (ids == null) return;
        for (int id : ids) {
            try {
                gerente.updateAppWidget(id, desenhar(c, id, s, gerente.getAppWidgetOptions(id)));
            } catch (RuntimeException e) {
                gerente.updateAppWidget(id, BaseWidget.estado(c, Resumo.Tipo.INDISPONIVEL, id));
            }
        }
    }

    /** Quantas linhas cabem (cabecalho, margens e o "e mais"). */
    static int linhasQueCabem(Bundle opcoes) {
        int h = opcoes != null ? opcoes.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 110) : 110;
        if (h <= 0) h = 110;
        int n = (h - 28 - 22 - 6 - 12) / 32;
        return Math.max(2, Math.min(LINHA.length, n));
    }

    static RemoteViews desenhar(Context c, int id, Resumo.Situacao s, Bundle opcoes) {
        if (s.tipo != Resumo.Tipo.OK || s.json == null) return BaseWidget.estado(c, s.tipo == Resumo.Tipo.OK ? Resumo.Tipo.INDISPONIVEL : s.tipo, id);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_habitos);
        int feitos = s.json.optInt("feitos", 0);
        int total = s.json.optInt("total", 0);
        String dia = s.json.optString("dia", "");

        v.setImageViewBitmap(R.id.widget_habitos_anel, anel(c, feitos, total));
        v.setTextViewText(R.id.widget_habitos_contagem, c.getString(R.string.widget_habitos_contagem, feitos, total));
        boolean completo = total > 0 && feitos >= total;
        Desenho.corTexto(c, v, R.id.widget_habitos_contagem, completo ? R.color.widget_status_verde : R.color.widget_texto);

        JSONArray lista = s.json.optJSONArray("habitos");
        int n = lista != null ? lista.length() : 0;
        v.setViewVisibility(R.id.widget_habitos_vazio, n == 0 ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.widget_habitos_lista, n == 0 ? View.GONE : View.VISIBLE);

        // Os que faltam primeiro quando nao cabem todos (o feito ja saiu do caminho).
        int cabem = linhasQueCabem(opcoes);
        boolean pendentesPrimeiro = n > cabem;
        JSONObject[] ordem = new JSONObject[n];
        int k = 0;
        for (int passo = 0; passo < (pendentesPrimeiro ? 2 : 1); passo++) {
            for (int i = 0; i < n; i++) {
                JSONObject h = lista.optJSONObject(i);
                if (h == null) continue;
                // passo 0: os que faltam (ou todos, se cabem); passo 1: os feitos.
                if (!pendentesPrimeiro || h.optBoolean("feito", false) == (passo == 1)) ordem[k++] = h;
            }
        }

        int mostradas = 0;
        for (int i = 0; i < LINHA.length; i++) {
            JSONObject h = i < k && i < cabem ? ordem[i] : null;
            if (h == null) {
                v.setViewVisibility(LINHA[i], View.GONE);
                continue;
            }
            mostradas++;
            boolean feito = h.optBoolean("feito", false);
            String nome = h.optString("nome", "");
            v.setViewVisibility(LINHA[i], View.VISIBLE);
            v.setImageViewResource(CIRCULO[i], feito ? R.drawable.widget_dia_cheio : R.drawable.widget_dia_aro);
            // Cor do habito so no circulo cheio (o aro segue o tema).
            v.setInt(CIRCULO[i], "setColorFilter", feito ? corDe(h.optString("cor", "")) : 0);
            v.setViewVisibility(CHECK[i], feito ? View.VISIBLE : View.GONE);
            v.setTextViewText(EMOJI[i], h.optString("icone", "✨"));
            v.setTextViewText(NOME[i], nome);
            Desenho.corTexto(c, v, NOME[i], feito ? R.color.widget_texto2 : R.color.widget_texto);
            v.setContentDescription(LINHA[i], c.getString(feito ? R.string.widget_habito_desmarcar : R.string.widget_habito_marcar, nome));
            v.setOnClickPendingIntent(LINHA[i], marcar(c, id, i, h.optString("id", ""), !feito, dia));
        }
        int resto = total - mostradas;
        v.setViewVisibility(R.id.widget_habitos_mais, resto > 0 && mostradas > 0 ? View.VISIBLE : View.GONE);
        v.setTextViewText(R.id.widget_habitos_mais, c.getString(R.string.widget_e_mais, Math.max(0, resto)));

        v.setOnClickPendingIntent(R.id.widget_habitos_cabecalho, BaseWidget.abrirNoApp(c, BaseWidget.codigo(id, 7), "/grow/habitos"));
        v.setOnClickPendingIntent(R.id.widget_habitos_vazio, BaseWidget.abrirNoApp(c, BaseWidget.codigo(id, 15), "/grow/habitos"));
        return v;
    }

    /** O toque numa linha: aviso EXPLICITO pra esta classe (nada de fora a recebe). */
    private static PendingIntent marcar(Context c, int idWidget, int linha, String habitoId, boolean feito, String dia) {
        Intent i = new Intent(c, HabitosWidget.class).setAction(MARCAR)
                .putExtra("habito", habitoId).putExtra("feito", feito).putExtra("dia", dia)
                .putExtra("segredo", segredo(c));
        return PendingIntent.getBroadcast(c, BaseWidget.codigo(idWidget, 9 + linha), i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Um aleatorio criado uma vez por instalacao e guardado so aqui. */
    private static synchronized String segredo(Context c) {
        android.content.SharedPreferences p = Resumo.prefs(c);
        String s = p.getString("habitos_segredo", null);
        if (s == null) {
            s = java.util.UUID.randomUUID().toString();
            p.edit().putString("habitos_segredo", s).commit();
        }
        return s;
    }

    private static int corDe(String hex) {
        try { return Color.parseColor(hex); } catch (Exception e) { return 0xFF7C3AED; }
    }

    /** O anel do dia (feitos / do dia), desenhado como imagem: igual em todo Android. */
    private static Bitmap anel(Context c, int feitos, int total) {
        int lado = 66;
        Bitmap b = Bitmap.createBitmap(lado, lado, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(b);
        float traco = lado * 0.13f;
        RectF r = new RectF(traco / 2, traco / 2, lado - traco / 2, lado - traco / 2);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(traco);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setColor(c.getColor(R.color.widget_habito_aro));
        cv.drawArc(r, 0, 360, false, p);
        if (total > 0 && feitos > 0) {
            p.setColor(c.getColor(R.color.widget_verde_marca));
            cv.drawArc(r, -90, 360f * Math.min(1f, feitos / (float) total), false, p);
        }
        return b;
    }
}
