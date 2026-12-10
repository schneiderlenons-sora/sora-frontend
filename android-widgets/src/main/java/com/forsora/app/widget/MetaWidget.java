package com.forsora.app.widget;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;

import com.forsora.app.R;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * "Meta" (2x2, fase 4): o anel de uma meta financeira. A soma (guardado +
 * investido) e a da aba Metas e vem pronta de GET /api/widget/metas
 * (sora-backend/src/services/widgetMetas.js), a mesma do iPhone.
 * Qual meta: toque e segure -> Personalizar (sem escolher, a mais nova).
 */
public class MetaWidget extends BaseWidget {

    @Override
    public void onUpdate(final Context contexto, final AppWidgetManager gerente, final int[] ids) {
        final PendingResult pendente = goAsync();
        new Thread(() -> {
            try {
                Resumo.Situacao s = Dia.buscar(contexto, Dia.METAS);
                for (int id : ids) {
                    try {
                        gerente.updateAppWidget(id, desenhar(contexto, id, s, gerente.getAppWidgetOptions(id)));
                    } catch (RuntimeException e) {
                        gerente.updateAppWidget(id, estado(contexto, Resumo.Tipo.INDISPONIVEL, id));
                    }
                }
            } finally {
                pendente.finish();
            }
        }).start();
    }

    @Override
    protected RemoteViews desenhar(Context c, int id, Resumo.Situacao s, Bundle opcoes) {
        if (s.tipo != Resumo.Tipo.OK) return estado(c, s.tipo, id);
        JSONArray lista = s.json != null ? s.json.optJSONArray("metas") : null;
        JSONObject m = escolhida(lista, Opcoes.cartao(c, id));
        if (m == null) return vazio(c, id);

        boolean mostrar = Opcoes.mostrarValores(c, id);
        boolean concluida = m.optBoolean("concluida", false);
        String titulo = m.optString("titulo", "");
        String pct = m.optString("pct_txt", "");
        String valor = mostrar ? m.optString("valor_txt", "") : m.optString("oculto_txt", "");

        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_meta);
        v.setImageViewBitmap(R.id.widget_meta_anel, anel(c, m.optDouble("parte", 0)));
        v.setTextViewText(R.id.widget_meta_pct, pct);
        v.setViewVisibility(R.id.widget_meta_pct, concluida ? View.GONE : View.VISIBLE);
        v.setViewVisibility(R.id.widget_meta_check, concluida ? View.VISIBLE : View.GONE);
        v.setTextViewText(R.id.widget_meta_titulo, titulo);
        v.setTextViewText(R.id.widget_meta_valor, valor);
        v.setContentDescription(R.id.widget_meta_raiz, concluida
                ? c.getString(R.string.widget_meta_alcancada, titulo)
                : c.getString(R.string.widget_meta_desc, titulo, pct, valor));
        v.setOnClickPendingIntent(R.id.widget_meta_raiz, abrirNoApp(c, codigo(id, 10), "/metas"));
        return v;
    }

    /** A meta escolhida nas opcoes; se sumiu (ou nenhuma), a primeira (a mais nova em aberto). */
    static JSONObject escolhida(JSONArray lista, String idEscolhido) {
        if (lista == null || lista.length() == 0) return null;
        if (idEscolhido != null) {
            for (int i = 0; i < lista.length(); i++) {
                JSONObject m = lista.optJSONObject(i);
                if (m != null && idEscolhido.equals(m.optString("id"))) return m;
            }
        }
        return lista.optJSONObject(0);
    }

    private static RemoteViews vazio(Context c, int id) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_estado);
        v.setImageViewResource(R.id.widget_estado_icone, R.drawable.widget_meta_alvo);
        v.setTextViewText(R.id.widget_estado_titulo, c.getString(R.string.widget_meta_vazio));
        v.setTextViewText(R.id.widget_estado_texto, c.getString(R.string.widget_meta_vazio_sub));
        v.setViewVisibility(R.id.widget_estado_botao, View.GONE);
        v.setOnClickPendingIntent(R.id.widget_estado_raiz, abrirNoApp(c, codigo(id, 10), "/metas"));
        return v;
    }

    /** O anel (parte de 0 a 1), desenhado como imagem na densidade da tela. */
    private static Bitmap anel(Context c, double parte) {
        float densidade = c.getResources().getDisplayMetrics().density;
        int lado = Math.max(24, Math.round(72 * densidade));
        Bitmap b = Bitmap.createBitmap(lado, lado, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(b);
        float traco = lado * 0.12f;
        RectF r = new RectF(traco / 2, traco / 2, lado - traco / 2, lado - traco / 2);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(traco);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setColor(c.getColor(R.color.widget_habito_aro));
        cv.drawArc(r, 0, 360, false, p);
        double f = Double.isNaN(parte) ? 0 : Math.max(0, Math.min(1, parte));
        if (f > 0) {
            p.setColor(c.getColor(R.color.widget_verde_marca));
            cv.drawArc(r, -90, (float) (360 * f), false, p);
        }
        return b;
    }
}
