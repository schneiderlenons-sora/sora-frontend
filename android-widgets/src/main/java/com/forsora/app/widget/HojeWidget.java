package com.forsora.app.widget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;

import com.forsora.app.R;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * "Hoje" (4x2, cresce ate 4x4): compromissos, tarefas e contas do dia - o
 * MESMO conteudo do resumo da manha no WhatsApp (servidor: widgetDia.js).
 * Cabem tantas linhas quanto a altura deixa.
 */
public class HojeWidget extends AppWidgetProvider {

    private static final int[] LINHA = { R.id.widget_hoje_linha0, R.id.widget_hoje_linha1, R.id.widget_hoje_linha2,
            R.id.widget_hoje_linha3, R.id.widget_hoje_linha4, R.id.widget_hoje_linha5, R.id.widget_hoje_linha6 };
    private static final int[] ICONE = { R.id.widget_hoje_icone0, R.id.widget_hoje_icone1, R.id.widget_hoje_icone2,
            R.id.widget_hoje_icone3, R.id.widget_hoje_icone4, R.id.widget_hoje_icone5, R.id.widget_hoje_icone6 };
    private static final int[] TITULO = { R.id.widget_hoje_titulo0, R.id.widget_hoje_titulo1, R.id.widget_hoje_titulo2,
            R.id.widget_hoje_titulo3, R.id.widget_hoje_titulo4, R.id.widget_hoje_titulo5, R.id.widget_hoje_titulo6 };
    private static final int[] DIREITA = { R.id.widget_hoje_direita0, R.id.widget_hoje_direita1, R.id.widget_hoje_direita2,
            R.id.widget_hoje_direita3, R.id.widget_hoje_direita4, R.id.widget_hoje_direita5, R.id.widget_hoje_direita6 };

    @Override
    public void onUpdate(final Context contexto, final AppWidgetManager gerente, final int[] ids) {
        final PendingResult pendente = goAsync();
        new Thread(() -> {
            try {
                Resumo.Situacao s = Dia.buscar(contexto, Dia.HOJE);
                for (int id : ids) {
                    try {
                        gerente.updateAppWidget(id, desenhar(contexto, id, s, gerente.getAppWidgetOptions(id)));
                    } catch (RuntimeException e) {
                        gerente.updateAppWidget(id, BaseWidget.estado(contexto, Resumo.Tipo.INDISPONIVEL, id));
                    }
                }
            } finally {
                pendente.finish();
            }
        }).start();
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager gerente, int id, Bundle opcoes) {
        onUpdate(c, gerente, new int[] { id });
    }

    @Override
    public void onDeleted(Context c, int[] ids) {
        for (int id : ids) Opcoes.apagar(c, id);
    }

    /** Quantas linhas cabem na altura do widget (cabecalho, margens e o "e mais"). */
    static int linhasQueCabem(Bundle opcoes) {
        int h = opcoes != null ? opcoes.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 110) : 110;
        if (h <= 0) h = 110;
        int n = (h - 32 - 26 - 16) / 30;
        return Math.max(2, Math.min(LINHA.length, n));
    }

    static RemoteViews desenhar(Context c, int id, Resumo.Situacao s, Bundle opcoes) {
        if (s.tipo != Resumo.Tipo.OK || s.json == null) return BaseWidget.estado(c, s.tipo == Resumo.Tipo.OK ? Resumo.Tipo.INDISPONIVEL : s.tipo, id);
        boolean mostrar = Opcoes.mostrarValores(c, id);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_hoje);

        v.setTextViewText(R.id.widget_hoje_dia, diaPorExtenso(s.json.optString("dia", "")));
        v.setViewVisibility(R.id.widget_hoje_offline, s.offline ? View.VISIBLE : View.GONE);
        if (s.offline) v.setTextViewText(R.id.widget_hoje_offline, c.getString(R.string.widget_as, Desenho.hora(s.atualizadoEm)));

        JSONArray itens = s.json.optJSONArray("itens");
        int n = itens != null ? itens.length() : 0;
        int cabem = linhasQueCabem(opcoes);
        v.setViewVisibility(R.id.widget_hoje_vazio, n == 0 ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.widget_hoje_lista, n == 0 ? View.GONE : View.VISIBLE);

        int mostradas = 0;
        for (int i = 0; i < LINHA.length; i++) {
            JSONObject it = i < n && i < cabem ? itens.optJSONObject(i) : null;
            if (it == null) {
                v.setViewVisibility(LINHA[i], View.GONE);
                continue;
            }
            mostradas++;
            v.setViewVisibility(LINHA[i], View.VISIBLE);
            String tipo = it.optString("tipo", "");
            v.setImageViewResource(ICONE[i], iconeDo(tipo));
            v.setInt(ICONE[i], "setBackgroundResource", tileDo(tipo));

            String titulo = it.optString("titulo", "");
            boolean feito = it.optBoolean("feito", false);
            v.setTextViewText(TITULO[i], feito ? riscado(titulo) : titulo);
            Desenho.corTexto(c, v, TITULO[i], feito ? R.color.widget_texto2 : R.color.widget_texto);

            // A hora manda; sem hora, o detalhe (valor da conta some com "Mostrar valores" desligado).
            String hora = it.isNull("hora") ? "" : it.optString("hora", "");
            String detalhe = it.isNull("detalhe") ? "" : it.optString("detalhe", "");
            boolean conta = it.optBoolean("conta", false);
            String direita = !hora.isEmpty() ? hora : (conta && !mostrar && !detalhe.isEmpty() ? Desenho.OCULTO : detalhe);
            v.setTextViewText(DIREITA[i], !hora.isEmpty() ? Desenho.negrito(direita) : direita);
            Desenho.corTexto(c, v, DIREITA[i], !hora.isEmpty() ? R.color.widget_texto : R.color.widget_texto2);
        }
        int resto = s.json.optInt("total", n) - mostradas;
        v.setViewVisibility(R.id.widget_hoje_mais, resto > 0 && mostradas > 0 ? View.VISIBLE : View.GONE);
        v.setTextViewText(R.id.widget_hoje_mais, c.getString(R.string.widget_e_mais, Math.max(0, resto)));

        v.setOnClickPendingIntent(R.id.widget_hoje_raiz, BaseWidget.abrirNoApp(c, BaseWidget.codigo(id, 7), "/grow/agenda"));
        return v;
    }

    private static CharSequence riscado(String s) {
        android.text.SpannableString t = new android.text.SpannableString(s);
        t.setSpan(new android.text.style.StrikethroughSpan(), 0, s.length(), android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        return t;
    }

    /** "2026-12-09" -> "Quarta, 9 de dez." (igual ao iPhone). */
    static String diaPorExtenso(String iso) {
        Locale pt = new Locale("pt", "BR");
        Date d;
        try {
            SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
            d = iso.isEmpty() ? new Date() : f.parse(iso);
        } catch (Exception e) {
            d = new Date();
        }
        String t = new SimpleDateFormat("EEEE, d 'de' MMM", pt).format(d).replace("-feira", "");
        return t.isEmpty() ? t : t.substring(0, 1).toUpperCase(pt) + t.substring(1);
    }

    static int iconeDo(String tipo) {
        switch (tipo) {
            case "compromisso": return R.drawable.widget_dia_agenda;
            case "aniversario": return R.drawable.widget_dia_presente;
            case "consulta": return R.drawable.widget_dia_consulta;
            case "manutencao": return R.drawable.widget_dia_manutencao;
            case "tarefa": return R.drawable.widget_dia_tarefa;
            case "divida": return R.drawable.widget_dia_divida;
            case "fatura": return R.drawable.widget_dia_cartao;
            case "fechamento": return R.drawable.widget_dia_documento;
            case "conta_negocio": return R.drawable.widget_dia_maleta;
            case "folha": return R.drawable.widget_dia_pessoas;
            default: return R.drawable.widget_dia_fixa;
        }
    }

    static int tileDo(String tipo) {
        switch (tipo) {
            case "compromisso": return R.drawable.widget_tile_violeta;
            case "aniversario": return R.drawable.widget_tile_rosa;
            case "consulta": case "manutencao": return R.drawable.widget_tile_teal;
            case "tarefa": return R.drawable.widget_tile_azul;
            default: return R.drawable.widget_tile_ambar;
        }
    }
}
