import WidgetKit
import SwiftUI
import AppIntents

// MARK: - Fase 4 (dez/2026): Meta, Mês em resumo, tela bloqueada e Central de Controle
//
// Como nas outras fases, número e texto vêm PRONTOS do servidor:
//   · "Mês em resumo" → campo `mes` do /api/widget/resumo (os números do dashboard);
//   · "Meta"          → /api/widget/metas (a mesma soma da aba Metas: guardado + investido).
// Na tela bloqueada, "Livre pra gastar" e "Próximas contas" reusam o retrato de
// sempre (ProvedorValores). Os botões da Central de Controle reusam o
// AbrirLancamentoIntent do "Lançar rápido".

private let verdeFase4 = Color(hex: 0x61D17B)
private let coralFase4 = Color(hex: 0xF08A8E)
private func vermelhoFase4(_ escuro: Bool) -> Color { escuro ? Color(hex: 0xFF9497) : Color(hex: 0xB42318) }
private func daquiUmaHora() -> Date { Date().addingTimeInterval(60 * 60) }
private func horaFase4(_ d: Date) -> String {
    let f = DateFormatter()
    f.dateFormat = "HH:mm"
    return f.string(from: d)
}

/// Mais de 10 widgets não cabem num `WidgetBundle` só: os da fase 4 vêm aqui
/// e entram no SoraWidgetsBundle por `SoraFase4Bundle().body`.
struct SoraFase4Bundle: WidgetBundle {
    var body: some Widget {
        MesWidgetKit()
        MetaWidgetKit()
        MetaBloqueioWidget()
        LivreBloqueioWidget()
        ContasBloqueioWidget()
        ControleLancarGasto()
        ControleMandarAudio()
    }
}

// MARK: - Modelo das metas (GET /api/widget/metas)

struct MetasWidget: Codable {
    let estado: String?
    let metas: [MetaResumo]
}

struct MetaResumo: Codable, Identifiable {
    let id: String
    let titulo: String
    let parte: Double
    let pct_txt: String
    let valor_txt: String
    let oculto_txt: String
    let prazo_txt: String
    let concluida: Bool
}

// MARK: Opções da Meta (toque e segure → Editar widget)

struct MetaEntidade: AppEntity {
    let id: String
    let titulo: String

    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Meta"
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(titulo)") }
    static var defaultQuery = MetaConsulta()
}

struct MetaConsulta: EntityQuery {
    func entities(for identifiers: [String]) async throws -> [MetaEntidade] {
        await metas().filter { identifiers.contains($0.id) }
    }

    func suggestedEntities() async throws -> [MetaEntidade] {
        await metas()
    }

    func defaultResult() async -> MetaEntidade? {
        await metas().first
    }

    private func metas() async -> [MetaEntidade] {
        var lista = ServicoDia.guardado("metas", como: MetasWidget.self)?.0.metas ?? []
        if lista.isEmpty, case .ok(let r, _, _) = await ServicoDia.buscar("metas", como: MetasWidget.self) {
            lista = r.metas
        }
        return lista.map { MetaEntidade(id: $0.id, titulo: $0.titulo) }
    }
}

struct OpcoesMeta: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "Meta"
    static var description = IntentDescription("Escolha a meta e o que o widget mostra.")

    @Parameter(title: "Meta")
    var meta: MetaEntidade?

    @Parameter(title: "Mostrar valores", default: true)
    var mostrarValores: Bool
}

struct EntradaMeta: TimelineEntry {
    let date: Date
    let situacao: SituacaoDe<MetasWidget>
    let mostrarValores: Bool
    let metaId: String?
}

/// Uma hora entre consultas; nada mudou → o servidor responde 304, sem corpo.
struct ProvedorMeta: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> EntradaMeta {
        EntradaMeta(date: .now, situacao: .ok(AmostraFase4.metas, atualizadoEm: .now, offline: false),
                    mostrarValores: true, metaId: nil)
    }

    func snapshot(for configuration: OpcoesMeta, in context: Context) async -> EntradaMeta {
        if context.isPreview {
            return EntradaMeta(date: .now, situacao: .ok(AmostraFase4.metas, atualizadoEm: .now, offline: false),
                               mostrarValores: configuration.mostrarValores, metaId: nil)
        }
        return EntradaMeta(date: .now, situacao: await ServicoDia.buscar("metas", como: MetasWidget.self),
                           mostrarValores: configuration.mostrarValores, metaId: configuration.meta?.id)
    }

    func timeline(for configuration: OpcoesMeta, in context: Context) async -> Timeline<EntradaMeta> {
        let e = EntradaMeta(date: .now, situacao: await ServicoDia.buscar("metas", como: MetasWidget.self),
                            mostrarValores: configuration.mostrarValores, metaId: configuration.meta?.id)
        return Timeline(entries: [e], policy: .after(daquiUmaHora()))
    }
}

// MARK: - Os widgets

struct MesWidgetKit: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "SoraMes", intent: OpcoesValores.self, provider: ProvedorValores()) { entrada in
            MesVista(entrada: entrada)
                .containerBackground(for: .widget) { FundoWidget() }
        }
        .configurationDisplayName("Mês em resumo")
        .description("Quanto entrou, quanto saiu e o saldo do mês.")
        .supportedFamilies([.systemSmall])
        .contentMarginsDisabled()
    }
}

struct MetaWidgetKit: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "SoraMeta", intent: OpcoesMeta.self, provider: ProvedorMeta()) { entrada in
            MetaVista(entrada: entrada)
                .containerBackground(for: .widget) { FundoWidget() }
        }
        .configurationDisplayName("Meta")
        .description("Quanto já foi guardado para uma meta.")
        .supportedFamilies([.systemSmall])
        .contentMarginsDisabled()
    }
}

// Tela bloqueada: widgets à parte (as margens e o desenho são outros). Na tela
// bloqueada o iPhone tira o fundo sozinho.

struct MetaBloqueioWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "SoraMetaBloqueio", intent: OpcoesMeta.self, provider: ProvedorMeta()) { entrada in
            MetaBloqueioVista(entrada: entrada)
                .containerBackground(for: .widget) { Color.clear }
        }
        .configurationDisplayName("Meta")
        .description("O anel da sua meta na tela bloqueada.")
        .supportedFamilies([.accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

struct LivreBloqueioWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "SoraLivreBloqueio", intent: OpcoesValores.self, provider: ProvedorValores()) { entrada in
            LivreBloqueioVista(entrada: entrada)
                .containerBackground(for: .widget) { Color.clear }
        }
        .configurationDisplayName("Livre pra gastar")
        .description("Quanto dá pra gastar por dia, na tela bloqueada.")
        .supportedFamilies([.accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

struct ContasBloqueioWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "SoraContasBloqueio", intent: OpcoesValores.self, provider: ProvedorValores()) { entrada in
            ContasBloqueioVista(entrada: entrada)
                .containerBackground(for: .widget) { Color.clear }
        }
        .configurationDisplayName("Próxima conta")
        .description("A próxima conta a vencer, na tela bloqueada.")
        .supportedFamilies([.accessoryRectangular, .accessoryInline])
    }
}

// MARK: - Central de Controle (iOS 18)
//
// O mesmo intent dos botões do "Lançar rápido": abre a ForSora, que troca pela
// conversa com a Sora no WhatsApp. ⚠️ Sem o widget conectado, o app abre a aba
// Widgets em vez do WhatsApp (ver AbrirLancamentoIntent).

struct ControleLancarGasto: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "com.forsora.app.controle.gasto") {
            ControlWidgetButton(action: AbrirLancamentoIntent(acao: "gasto")) {
                Label("Lançar gasto", systemImage: "minus.circle.fill")
            }
        }
        .displayName("Lançar gasto")
        .description("Abre a conversa com a ForSora para lançar um gasto.")
    }
}

struct ControleMandarAudio: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "com.forsora.app.controle.audio") {
            ControlWidgetButton(action: AbrirLancamentoIntent(acao: "audio")) {
                Label("Áudio pra ForSora", systemImage: "mic.fill")
            }
        }
        .displayName("Áudio pra ForSora")
        .description("Abre a conversa com a ForSora para mandar um áudio.")
    }
}

// MARK: - Mês em resumo

struct MesVista: View {
    let entrada: EntradaNumeros

    var body: some View {
        switch entrada.situacao {
        case .ok(let r, let em, let offline):
            if let m = r.mes {
                MesConteudo(m: m, mostrar: entrada.mostrarValores, atualizadoEm: em, offline: offline)
            } else {
                // Retrato guardado antes da fase 4: a próxima consulta já traz o `mes`.
                EstadoIndisponivel()
            }
        case .desconectado:
            EstadoConectar()
        case .foraDoPlano:
            EstadoForaDoPlano()
        case .indisponivel:
            EstadoIndisponivel()
        }
    }
}

private struct MesConteudo: View {
    let m: MesResumo
    let mostrar: Bool
    let atualizadoEm: Date
    let offline: Bool
    @Environment(\.colorScheme) private var esquema

    var body: some View {
        let escuro = esquema == .dark
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                Text(offline ? "Às \(horaFase4(atualizadoEm))" : m.titulo)
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                Spacer(minLength: 0)
                MarcaSora(tamanho: 16)
            }
            Text(mostrar ? m.saldo_txt : m.oculto_txt)
                .font(.system(size: 26, weight: .bold, design: .rounded))
                .monospacedDigit()
                .lineLimit(1)
                .minimumScaleFactor(0.5)
                .foregroundStyle(m.negativo && mostrar ? vermelhoFase4(escuro) : Color.primary)
                .widgetAccentable()
                .padding(.top, 4)
            Spacer(minLength: 0)
            BarraMes(rotulo: "Entrou", valor: mostrar ? m.entrou_txt : "••••", parte: m.parte_entrou, cor: verdeFase4)
            BarraMes(rotulo: "Saiu", valor: mostrar ? m.saiu_txt : "••••", parte: m.parte_saiu, cor: coralFase4)
                .padding(.top, 8)
        }
        .padding(16)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .accessibilityElement(children: .combine)
        .accessibilityLabel(mostrar
            ? "\(m.titulo) de \(m.nome): \(m.saldo_txt). Entrou \(m.entrou_txt), saiu \(m.saiu_txt)."
            : "\(m.titulo) de \(m.nome), valores escondidos.")
        .widgetURL(URL(string: "https://www.forsora.com/dashboard"))
    }
}

private struct BarraMes: View {
    let rotulo: String
    let valor: String
    let parte: Double
    let cor: Color

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 4) {
                Text(rotulo).foregroundStyle(.secondary)
                Spacer(minLength: 0)
                Text(valor).monospacedDigit()
            }
            .font(.system(size: 11.5, weight: .semibold))
            .lineLimit(1)
            GeometryReader { g in
                let fracao = CGFloat(min(1, max(0, parte)))
                ZStack(alignment: .leading) {
                    Capsule().fill(Color.primary.opacity(0.08))
                    if fracao > 0 {
                        Capsule().fill(cor).frame(width: max(7, g.size.width * fracao))
                    }
                }
            }
            .frame(height: 7)
        }
    }
}

// MARK: - Meta (tela inicial)

struct MetaVista: View {
    let entrada: EntradaMeta

    var body: some View {
        switch entrada.situacao {
        case .ok(let r, _, _):
            if let m = r.metas.first(where: { $0.id == entrada.metaId }) ?? r.metas.first {
                MetaPequeno(m: m, mostrar: entrada.mostrarValores)
            } else {
                EstadoMensagem(simbolo: "target", titulo: "Nenhuma meta", texto: "Crie uma meta na aba Metas da ForSora.")
            }
        case .desconectado:
            EstadoConectar()
        case .foraDoPlano:
            EstadoForaDoPlano()
        case .indisponivel:
            EstadoIndisponivel()
        }
    }
}

private struct MetaPequeno: View {
    let m: MetaResumo
    let mostrar: Bool

    var body: some View {
        VStack(spacing: 0) {
            AnelMeta(parte: m.parte, concluida: m.concluida, texto: m.pct_txt, tamanho: 72)
            Spacer(minLength: 6)
            Text(m.titulo)
                .font(.system(size: 13, weight: .semibold))
                .lineLimit(1)
            Text(mostrar ? m.valor_txt : m.oculto_txt)
                .font(.system(size: 11.5, weight: .medium))
                .monospacedDigit()
                .foregroundStyle(.secondary)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
                .padding(.top, 2)
        }
        .padding(16)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .accessibilityElement(children: .combine)
        .accessibilityLabel(m.concluida
            ? "Meta \(m.titulo) alcançada."
            : "Meta \(m.titulo), \(m.pct_txt). \(mostrar ? m.valor_txt : m.oculto_txt).")
        .widgetURL(URL(string: "https://www.forsora.com/metas"))
    }
}

private struct AnelMeta: View {
    let parte: Double
    let concluida: Bool
    let texto: String
    let tamanho: CGFloat

    var body: some View {
        let traco = tamanho * 0.12
        ZStack {
            Circle().stroke(Color.primary.opacity(0.10), lineWidth: traco)
            Circle()
                .trim(from: 0, to: CGFloat(min(1, max(0, parte))))
                .stroke(verdeFase4, style: StrokeStyle(lineWidth: traco, lineCap: .round))
                .rotationEffect(.degrees(-90))
                .widgetAccentable()
            if concluida {
                Image(systemName: "checkmark")
                    .font(.system(size: tamanho * 0.30, weight: .bold))
                    .foregroundStyle(verdeFase4)
            } else {
                Text(texto)
                    .font(.system(size: tamanho * 0.26, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
            }
        }
        .padding(traco / 2)
        .frame(width: tamanho, height: tamanho)
    }
}

// MARK: - Tela bloqueada

/// Estado especial em tamanho de tela bloqueada (os da tela inicial não cabem).
private struct EstadoBloqueio: View {
    let simbolo: String
    let texto: String
    var conectar: Bool = false
    @Environment(\.widgetFamily) private var familia

    var body: some View {
        Group {
            switch familia {
            case .accessoryCircular:
                ZStack {
                    AccessoryWidgetBackground()
                    Image(systemName: simbolo).font(.system(size: 20, weight: .semibold))
                }
            case .accessoryInline:
                Label(texto, systemImage: simbolo)
            default:
                VStack(alignment: .leading, spacing: 2) {
                    Label("ForSora", systemImage: simbolo)
                        .font(.caption)
                        .foregroundStyle(.secondary)
                    Text(texto)
                        .font(.headline)
                        .lineLimit(2)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .accessibilityElement(children: .combine)
        .widgetURL(conectar ? URL(string: "https://www.forsora.com/widgets") : nil)
    }
}

private struct EstadosBloqueio<Conteudo: View>: View {
    let situacao: SituacaoWidget
    @ViewBuilder let conteudo: (ResumoWidget) -> Conteudo

    var body: some View {
        switch situacao {
        case .ok(let r, _, _): conteudo(r)
        case .desconectado: EstadoBloqueio(simbolo: "link", texto: "Conecte na ForSora", conectar: true)
        case .foraDoPlano: EstadoBloqueio(simbolo: "lock", texto: "Fora do seu plano")
        case .indisponivel: EstadoBloqueio(simbolo: "wifi.slash", texto: "Sem dados agora")
        }
    }
}

// MARK: Livre pra gastar

struct LivreBloqueioVista: View {
    let entrada: EntradaNumeros

    var body: some View {
        EstadosBloqueio(situacao: entrada.situacao) { r in
            if let l = r.livre {
                LivreBloqueio(l: l, mostrar: entrada.mostrarValores)
            } else {
                EstadoBloqueio(simbolo: "wifi.slash", texto: "Sem dados agora")
            }
        }
    }
}

private struct LivreBloqueio: View {
    let l: LivreResumo
    let mostrar: Bool
    @Environment(\.widgetFamily) private var familia

    var body: some View {
        let numero = mostrar ? l.numero : "•••"
        let vermelho = l.estado == "vermelho"
        Group {
            switch familia {
            case .accessoryCircular:
                Gauge(value: min(1, max(0, l.nivel))) {
                    if vermelho {
                        Image(systemName: "exclamationmark.triangle.fill")
                    } else {
                        Text("dia")
                    }
                } currentValueLabel: {
                    Text(numero)
                        .monospacedDigit()
                        .minimumScaleFactor(0.5)
                }
                .gaugeStyle(.accessoryCircular)
                .widgetAccentable()
            case .accessoryInline:
                if vermelho {
                    Text("\(l.prefixo) \(numero) \(l.abaixo)")
                } else {
                    Text("Livre \(l.prefixo) \(numero) \(l.sufixo)")
                }
            default:
                VStack(alignment: .leading, spacing: 1) {
                    Text(vermelho ? l.status : "Livre hoje")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                    HStack(alignment: .firstTextBaseline, spacing: 3) {
                        Text("\(l.prefixo) \(numero)")
                            .font(.system(size: 22, weight: .bold, design: .rounded))
                            .monospacedDigit()
                            .lineLimit(1)
                            .minimumScaleFactor(0.6)
                            .widgetAccentable()
                        Text(vermelho ? l.abaixo : l.sufixo)
                            .font(.caption)
                            .lineLimit(1)
                    }
                    Text(mostrar ? l.resto : l.resto_oculto)
                        .font(.caption)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .widgetURL(URL(string: "https://www.forsora.com/previstos"))
    }
}

// MARK: Próxima conta

struct ContasBloqueioVista: View {
    let entrada: EntradaNumeros

    var body: some View {
        EstadosBloqueio(situacao: entrada.situacao) { r in
            if let c = r.contas {
                ContasBloqueio(c: c, mostrar: entrada.mostrarValores)
            } else {
                EstadoBloqueio(simbolo: "wifi.slash", texto: "Sem dados agora")
            }
        }
    }
}

private struct ContasBloqueio: View {
    let c: ContasResumo
    let mostrar: Bool
    @Environment(\.widgetFamily) private var familia

    var body: some View {
        Group {
            if let p = c.itens.first {
                if familia == .accessoryInline {
                    Label("\(p.titulo) · \(p.sub)", systemImage: p.atrasada ? "exclamationmark.triangle.fill" : "calendar")
                } else {
                    VStack(alignment: .leading, spacing: 1) {
                        Label(p.atrasada ? "Conta atrasada" : "Próxima conta",
                              systemImage: p.atrasada ? "exclamationmark.triangle.fill" : "calendar")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                        Text(p.titulo)
                            .font(.headline)
                            .lineLimit(1)
                            .widgetAccentable()
                        Text(mostrar ? "\(p.sub) · \(p.valor_txt)" : p.sub)
                            .font(.caption)
                            .monospacedDigit()
                            .lineLimit(1)
                            .minimumScaleFactor(0.8)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
            } else if familia == .accessoryInline {
                Label("Nada vence em 7 dias", systemImage: "checkmark.circle")
            } else {
                VStack(alignment: .leading, spacing: 1) {
                    Label("Próximas contas", systemImage: "checkmark.circle")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                    Text("Nada vence nos próximos 7 dias")
                        .font(.headline)
                        .lineLimit(2)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .widgetURL(URL(string: "https://www.forsora.com/previstos"))
    }
}

// MARK: Meta

struct MetaBloqueioVista: View {
    let entrada: EntradaMeta

    var body: some View {
        switch entrada.situacao {
        case .ok(let r, _, _):
            if let m = r.metas.first(where: { $0.id == entrada.metaId }) ?? r.metas.first {
                MetaBloqueio(m: m, mostrar: entrada.mostrarValores)
            } else {
                EstadoBloqueio(simbolo: "target", texto: "Nenhuma meta")
            }
        case .desconectado:
            EstadoBloqueio(simbolo: "link", texto: "Conecte na ForSora", conectar: true)
        case .foraDoPlano:
            EstadoBloqueio(simbolo: "lock", texto: "Fora do seu plano")
        case .indisponivel:
            EstadoBloqueio(simbolo: "wifi.slash", texto: "Sem dados agora")
        }
    }
}

private struct MetaBloqueio: View {
    let m: MetaResumo
    let mostrar: Bool
    @Environment(\.widgetFamily) private var familia

    var body: some View {
        let parte = min(1, max(0, m.parte))
        Group {
            switch familia {
            case .accessoryCircular:
                Gauge(value: parte) {
                    Image(systemName: "target")
                } currentValueLabel: {
                    if m.concluida {
                        Image(systemName: "checkmark")
                    } else {
                        Text(m.pct_txt)
                            .monospacedDigit()
                            .minimumScaleFactor(0.5)
                    }
                }
                .gaugeStyle(.accessoryCircularCapacity)
                .widgetAccentable()
            case .accessoryInline:
                Label("\(m.titulo) \(m.pct_txt)", systemImage: m.concluida ? "checkmark.circle" : "target")
            default:
                VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: 4) {
                        Text(m.titulo)
                            .font(.headline)
                            .lineLimit(1)
                        Spacer(minLength: 0)
                        Text(m.pct_txt)
                            .font(.headline)
                            .monospacedDigit()
                    }
                    Gauge(value: parte) { EmptyView() }
                        .gaugeStyle(.accessoryLinearCapacity)
                        .widgetAccentable()
                    Text(mostrar ? m.valor_txt : m.oculto_txt)
                        .font(.caption)
                        .monospacedDigit()
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .widgetURL(URL(string: "https://www.forsora.com/metas"))
    }
}

// MARK: - Amostra (galeria de widgets e "carregando")

enum AmostraFase4 {
    static let metas = MetasWidget(estado: "ok", metas: [
        MetaResumo(id: "amostra", titulo: "Viagem", parte: 0.68, pct_txt: "68%", valor_txt: "R$ 3.400 de 5.000",
                   oculto_txt: "Faltam 32%", prazo_txt: "Até mar/2027", concluida: false),
    ])
}
