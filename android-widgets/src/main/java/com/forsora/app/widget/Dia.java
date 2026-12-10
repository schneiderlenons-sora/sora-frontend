package com.forsora.app.widget;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Fase 3: os retratos do "Hoje" (GET /api/widget/hoje) e do "Habitos"
 * (GET /api/widget/habitos), e o marcar habito (POST /api/widget/habitos/:id).
 *
 * Mesmo jeito do Resumo: o texto vem pronto do servidor
 * (sora-backend/src/services/widgetDia.js, o mesmo do iPhone), ETag -> 304 e,
 * sem internet, o ultimo retrato guardado. Cada endereco tem o seu cache, e o
 * cache e da CHAVE que o buscou (outra conta conectada nao ve o retrato antigo).
 */
public final class Dia {

    public static final String HOJE = "hoje";
    public static final String HABITOS = "habitos";
    /** Fase 4: as metas financeiras (GET /api/widget/metas), mesmo cache e ETag. */
    public static final String METAS = "metas";

    private static final long FRESCO_MS = 90 * 1000;

    private Dia() {}

    private static String k(String nome, String campo) {
        return "dia_" + nome + "_" + campo;
    }

    /** O ultimo retrato guardado, se for da chave conectada agora. */
    static JSONObject guardado(Context c, String nome) {
        SharedPreferences p = Resumo.prefs(c);
        String chave = p.getString("chave", null);
        if (chave == null || !chave.equals(p.getString(k(nome, "chave"), null))) return null;
        String corpo = p.getString(k(nome, "corpo"), null);
        if (corpo == null) return null;
        try { return new JSONObject(corpo); } catch (Exception e) { return null; }
    }

    private static void guardar(Context c, String nome, String corpo, String etag) {
        SharedPreferences p = Resumo.prefs(c);
        p.edit().putString(k(nome, "corpo"), corpo).putString(k(nome, "etag"), etag)
                .putString(k(nome, "chave"), p.getString("chave", null))
                .putLong(k(nome, "em"), System.currentTimeMillis()).apply();
    }

    private static void esquecer(Context c, String nome) {
        Resumo.prefs(c).edit().remove(k(nome, "corpo")).remove(k(nome, "etag"))
                .remove(k(nome, "chave")).remove(k(nome, "em")).apply();
    }

    /** Busca o retrato. Roda FORA da linha principal (rede). */
    public static Resumo.Situacao buscar(Context c, String nome) {
        SharedPreferences p = Resumo.prefs(c);
        String chave = p.getString("chave", null);
        if (chave == null) {
            esquecer(c, nome);
            return new Resumo.Situacao(Resumo.Tipo.DESCONECTADO, null, 0, false);
        }
        long em = p.getLong(k(nome, "em"), 0);
        long agora = System.currentTimeMillis();
        JSONObject g = guardado(c, nome);
        if (g != null && em > 0 && agora - em >= 0 && agora - em < FRESCO_MS) {
            return new Resumo.Situacao(Resumo.Tipo.OK, g, em, false);
        }
        HttpURLConnection con = null;
        try {
            con = (HttpURLConnection) new URL(p.getString("api", Resumo.API_PADRAO) + "/api/widget/" + nome).openConnection();
            con.setConnectTimeout(15000);
            con.setReadTimeout(15000);
            con.setRequestProperty("Authorization", "Bearer " + chave);
            String etag = p.getString(k(nome, "etag"), null);
            if (etag != null && g != null) con.setRequestProperty("If-None-Match", etag);

            int status = con.getResponseCode();
            if (status == 304 && g != null) {
                p.edit().putLong(k(nome, "em"), System.currentTimeMillis()).apply();
                return new Resumo.Situacao(Resumo.Tipo.OK, g, System.currentTimeMillis(), false);
            }
            if (status == 401) {
                p.edit().remove("chave").apply();
                esquecer(c, nome);
                return new Resumo.Situacao(Resumo.Tipo.DESCONECTADO, null, 0, false);
            }
            if (status != 200) return doGuardado(c, nome);
            String corpo = Resumo.ler(con.getInputStream());
            JSONObject j = new JSONObject(corpo);
            String estado = j.optString("estado", "");
            if (estado.equals("plano") || estado.equals("teste") || estado.equals("desligado")) {
                esquecer(c, nome);
                return new Resumo.Situacao(Resumo.Tipo.FORA_DO_PLANO, null, 0, false);
            }
            if (!estado.equals("ok")) return doGuardado(c, nome);
            guardar(c, nome, corpo, con.getHeaderField("ETag"));
            return new Resumo.Situacao(Resumo.Tipo.OK, j, System.currentTimeMillis(), false);
        } catch (Exception e) {
            return doGuardado(c, nome);
        } finally {
            if (con != null) con.disconnect();
        }
    }

    private static Resumo.Situacao doGuardado(Context c, String nome) {
        JSONObject g = guardado(c, nome);
        if (g != null) return new Resumo.Situacao(Resumo.Tipo.OK, g, Resumo.prefs(c).getLong(k(nome, "em"), 0), true);
        return new Resumo.Situacao(Resumo.Tipo.INDISPONIVEL, null, 0, false);
    }

    /**
     * Troca o estado de UM habito no retrato guardado, ANTES da rede: o widget
     * se redesenha na hora. Devolve o retrato de antes (pra desfazer se falhar).
     */
    static String marcarLocal(Context c, String habitoId, boolean feito) {
        SharedPreferences p = Resumo.prefs(c);
        String antes = p.getString(k(HABITOS, "corpo"), null);
        JSONObject g = guardado(c, HABITOS);
        if (g == null) return antes;
        try {
            JSONArray lista = g.optJSONArray("habitos");
            int feitos = g.optInt("feitos", 0);
            for (int i = 0; lista != null && i < lista.length(); i++) {
                JSONObject h = lista.getJSONObject(i);
                if (!habitoId.equals(h.optString("id")) || h.optBoolean("feito") == feito) continue;
                h.put("feito", feito);
                feitos += feito ? 1 : -1;
            }
            g.put("feitos", Math.max(0, feitos));
            p.edit().putString(k(HABITOS, "corpo"), g.toString()).apply();
        } catch (Exception ignorado) {
            // Sem a troca na hora: o servidor responde e o widget redesenha igual.
        }
        return antes;
    }

    /**
     * Marca (ou desmarca) no servidor. 200 = marcado; 409 = o dia virou (nao
     * marcou, mas veio a lista do dia novo). Falhou: volta o retrato de antes.
     */
    static void marcar(Context c, String habitoId, boolean feito, String dia, String antes) {
        SharedPreferences p = Resumo.prefs(c);
        String chave = p.getString("chave", null);
        if (chave == null) return;
        HttpURLConnection con = null;
        try {
            con = (HttpURLConnection) new URL(p.getString("api", Resumo.API_PADRAO) + "/api/widget/habitos/" + habitoId).openConnection();
            con.setRequestMethod("POST");
            con.setConnectTimeout(15000);
            con.setReadTimeout(15000);
            con.setDoOutput(true);
            con.setRequestProperty("Authorization", "Bearer " + chave);
            con.setRequestProperty("Content-Type", "application/json");
            JSONObject corpo = new JSONObject().put("feito", feito);
            if (dia != null && !dia.isEmpty()) corpo.put("dia", dia);
            try (OutputStream out = con.getOutputStream()) { out.write(corpo.toString().getBytes("UTF-8")); }
            int status = con.getResponseCode();
            if (status == 200 || status == 409) {
                // 409 vem pelo fluxo de erro (getInputStream lança acima de 399).
                String resposta = Resumo.ler(status == 200 ? con.getInputStream() : con.getErrorStream());
                new JSONObject(resposta); // so guarda se for JSON valido
                guardar(c, HABITOS, resposta, null);
                return;
            }
        } catch (Exception ignorado) {
            // cai no desfazer abaixo
        } finally {
            if (con != null) con.disconnect();
        }
        if (antes != null) p.edit().putString(k(HABITOS, "corpo"), antes).apply();
    }
}
