import Foundation

// MARK: - Fase 3: "Hoje" e "Hábitos" (GET /api/widget/hoje e /api/widget/habitos)
//
// Como no ServicoResumo, o texto vem pronto do servidor
// (sora-backend/src/services/widgetDia.js) e o widget só desenha. O "Hoje" é o
// mesmo conteúdo do resumo da manhã no WhatsApp; o "Hábitos", a mesma regra da
// aba Hábitos.

struct HojeWidget: Codable {
    let estado: String?
    let dia: String?
    let itens: [ItemHoje]
    let mais: Int
    let total: Int
}

struct ItemHoje: Codable, Identifiable {
    let id: String
    /// Desenha o ícone vetorial (SF Symbol); `icone` (emoji) é a reserva.
    let tipo: String?
    let icone: String
    let titulo: String
    let hora: String?
    let detalhe: String?
    let conta: Bool
    let feito: Bool
}

struct HabitosWidget: Codable {
    let estado: String?
    let dia: String?
    let feitos: Int
    let total: Int
    let habitos: [HabitoHoje]
    let mais: Int
}

struct HabitoHoje: Codable, Identifiable {
    let id: String
    let nome: String
    let icone: String
    let cor: String
    let feito: Bool
    let evitar: Bool
}

/// O que o widget consegue mostrar agora (o mesmo jeito do SituacaoWidget).
enum SituacaoDe<T> {
    case ok(T, atualizadoEm: Date, offline: Bool)
    case desconectado
    case foraDoPlano
    case indisponivel
}

// MARK: - Busca e cache (um retrato por endereço)

enum ServicoDia {
    private static let padrao = UserDefaults.standard

    private static func chaves(_ nome: String) -> (corpo: String, etag: String, em: String) {
        ("sora.\(nome).corpo", "sora.\(nome).etag", "sora.\(nome).em")
    }

    static func guardado<T: Decodable>(_ nome: String, como: T.Type) -> (T, Date)? {
        let k = chaves(nome)
        guard let dados = padrao.data(forKey: k.corpo),
              let r = try? JSONDecoder().decode(T.self, from: dados) else { return nil }
        return (r, padrao.object(forKey: k.em) as? Date ?? .distantPast)
    }

    static func guardar(_ nome: String, dados: Data, etag: String?) {
        let k = chaves(nome)
        padrao.set(dados, forKey: k.corpo)
        padrao.set(etag, forKey: k.etag)
        padrao.set(Date(), forKey: k.em)
    }

    private static func esquecer(_ nome: String) {
        let k = chaves(nome)
        [k.corpo, k.etag, k.em].forEach { padrao.removeObject(forKey: $0) }
    }

    private static func estadoDe(_ dados: Data) -> String? {
        (try? JSONSerialization.jsonObject(with: dados) as? [String: Any])?["estado"] as? String
    }

    /// GET com o ETag do último retrato: nada mudou → 304, sem corpo.
    static func buscar<T: Decodable>(_ nome: String, como: T.Type) async -> SituacaoDe<T> {
        guard let chave = ChaveWidget.chave else {
            esquecer(nome)
            return .desconectado
        }
        guard let url = URL(string: "\(ChaveWidget.api)/api/widget/\(nome)") else { return .indisponivel }
        var pedido = URLRequest(url: url)
        pedido.timeoutInterval = 15
        pedido.setValue("Bearer \(chave)", forHTTPHeaderField: "Authorization")
        if guardado(nome, como: T.self) != nil, let etag = padrao.string(forKey: chaves(nome).etag) {
            pedido.setValue(etag, forHTTPHeaderField: "If-None-Match")
        }
        do {
            let (dados, resposta) = try await URLSession.shared.data(for: pedido)
            let http = resposta as? HTTPURLResponse
            let status = http?.statusCode ?? 0
            if status == 304, let ultimo = guardado(nome, como: T.self) {
                padrao.set(Date(), forKey: chaves(nome).em)
                return .ok(ultimo.0, atualizadoEm: Date(), offline: false)
            }
            if status == 401 { esquecer(nome); return .desconectado }
            let estado = estadoDe(dados)
            if ["plano", "teste", "desligado"].contains(estado ?? "") { esquecer(nome); return .foraDoPlano }
            guard status == 200, estado == "ok", let r = try? JSONDecoder().decode(T.self, from: dados) else {
                return deGuardado(nome, como: T.self)
            }
            guardar(nome, dados: dados, etag: http?.value(forHTTPHeaderField: "ETag"))
            return .ok(r, atualizadoEm: Date(), offline: false)
        } catch {
            return deGuardado(nome, como: T.self)
        }
    }

    private static func deGuardado<T: Decodable>(_ nome: String, como: T.Type) -> SituacaoDe<T> {
        if let ultimo = guardado(nome, como: T.self) { return .ok(ultimo.0, atualizadoEm: ultimo.1, offline: true) }
        return .indisponivel
    }

    // MARK: Marcar hábito

    /// Marca (ou desmarca) e guarda a lista que o servidor devolve. O widget
    /// muda NA HORA (o retrato guardado é trocado antes da rede) e, se a rede
    /// falhar, volta ao que era.
    static func marcar(habitoId: String, feito: Bool, dia: String?) async {
        guard let chave = ChaveWidget.chave,
              let url = URL(string: "\(ChaveWidget.api)/api/widget/habitos/\(habitoId)") else { return }

        let antes = padrao.data(forKey: chaves("habitos").corpo)
        if let atual = guardado("habitos", como: HabitosWidget.self)?.0 {
            let mudou = atual.habitos.contains { $0.id == habitoId && $0.feito != feito }
            let lista = atual.habitos.map { h in
                h.id == habitoId ? HabitoHoje(id: h.id, nome: h.nome, icone: h.icone, cor: h.cor, feito: feito, evitar: h.evitar) : h
            }
            let novo = HabitosWidget(estado: atual.estado, dia: atual.dia,
                                     feitos: max(0, atual.feitos + (mudou ? (feito ? 1 : -1) : 0)),
                                     total: atual.total, habitos: lista, mais: atual.mais)
            if let dados = try? JSONEncoder().encode(novo) { guardar("habitos", dados: dados, etag: nil) }
        }

        var pedido = URLRequest(url: url)
        pedido.httpMethod = "POST"
        pedido.timeoutInterval = 15
        pedido.setValue("Bearer \(chave)", forHTTPHeaderField: "Authorization")
        pedido.setValue("application/json", forHTTPHeaderField: "Content-Type")
        var corpo: [String: Any] = ["feito": feito]
        if let dia { corpo["dia"] = dia }
        pedido.httpBody = try? JSONSerialization.data(withJSONObject: corpo)

        do {
            let (dados, resposta) = try await URLSession.shared.data(for: pedido)
            let status = (resposta as? HTTPURLResponse)?.statusCode ?? 0
            // 200 = marcado; 409 = o dia virou (não marcou, mas veio a lista nova).
            if (status == 200 || status == 409), (try? JSONDecoder().decode(HabitosWidget.self, from: dados)) != nil {
                guardar("habitos", dados: dados, etag: nil)
                return
            }
        } catch {}
        // Falhou: desfaz o que o widget mostrou.
        if let antes { padrao.set(antes, forKey: chaves("habitos").corpo) }
    }
}
