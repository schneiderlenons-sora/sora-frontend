package com.forsora.app.widget;

import android.content.Context;
import android.os.Bundle;
import android.widget.RemoteViews;

import com.forsora.app.R;

import org.json.JSONObject;

import java.util.Locale;

/**
 * "Mes em resumo" (2x2, fase 4): o saldo do mes e as barras de entrou/saiu.
 * Os numeros sao os do dashboard e vem prontos no campo `mes` do retrato
 * (sora-backend/src/services/widgetResumo.js), o mesmo do iPhone.
 */
public class MesWidget extends BaseWidget {

    @Override
    protected RemoteViews desenhar(Context c, int id, Resumo.Situacao s, Bundle opcoes) {
        if (s.tipo != Resumo.Tipo.OK) return estado(c, s.tipo, id);
        JSONObject m = s.json != null ? s.json.optJSONObject("mes") : null;
        // Retrato guardado antes da fase 4: a proxima consulta ja traz o `mes`.
        if (m == null) return estado(c, Resumo.Tipo.INDISPONIVEL, id);

        boolean mostrar = Opcoes.mostrarValores(c, id);
        String titulo = m.optString("titulo", c.getString(R.string.widget_mes_titulo));
        String saldo = m.optString("saldo_txt", "");
        String entrou = m.optString("entrou_txt", "");
        String saiu = m.optString("saiu_txt", "");

        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_mes);
        v.setTextViewText(R.id.widget_mes_titulo, s.offline
                ? c.getString(R.string.widget_atualizado_as, Desenho.hora(s.atualizadoEm)) : titulo);
        v.setTextViewText(R.id.widget_mes_saldo, mostrar ? saldo : m.optString("oculto_txt", "••••"));
        Desenho.corTexto(c, v, R.id.widget_mes_saldo,
                mostrar && m.optBoolean("negativo", false) ? R.color.widget_vermelho : R.color.widget_texto);
        v.setTextViewText(R.id.widget_mes_entrou, mostrar ? entrou : "••••");
        v.setTextViewText(R.id.widget_mes_saiu, mostrar ? saiu : "••••");
        v.setProgressBar(R.id.widget_mes_barra_entrou, 1000, barra(m.optDouble("parte_entrou", 0)), false);
        v.setProgressBar(R.id.widget_mes_barra_saiu, 1000, barra(m.optDouble("parte_saiu", 0)), false);

        String nomeMes = m.optString("nome", "");
        String rotulo = nomeMes.isEmpty() ? titulo : titulo + " de " + nomeMes.toLowerCase(new Locale("pt", "BR"));
        v.setContentDescription(R.id.widget_mes_raiz, mostrar
                ? c.getString(R.string.widget_mes_desc, rotulo, saldo, entrou, saiu)
                : c.getString(R.string.widget_mes_desc_oculto, rotulo));
        v.setOnClickPendingIntent(R.id.widget_mes_raiz, abrirNoApp(c, codigo(id, 9), "/dashboard"));
        return v;
    }

    /** 0..1 -> 0..1000. Parte pequena mas nao zero ainda aparece (um toquinho de barra). */
    static int barra(double parte) {
        if (!(parte > 0)) return 0;
        return (int) Math.max(30, Math.min(1000, Math.round(parte * 1000)));
    }
}
