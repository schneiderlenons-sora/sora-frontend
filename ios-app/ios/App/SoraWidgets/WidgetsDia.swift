import WidgetKit
import SwiftUI
import AppIntents

// MARK: - Fase 3: "Hoje" e "Hábitos"
//
// Mesmo visual dos widgets da fase 2 (fundo, marca, tipografia). Os dados vêm
// prontos do servidor (ServicoDia). O "Hábitos" é INTERATIVO: o toque na linha
// marca o hábito sem abrir o app (iOS 17+; o alvo é iOS 18).

// MARK: Marcar hábito (roda no próprio widget, sem abrir o app)

struct MarcarHabitoIntent: AppIntent {
    static var title: LocalizedStringResource = "Marcar hábito"
    static var description = IntentDescription("Marca ou desmarca um hábito de hoje.")
    static var isDiscoverable: Bool = false

    @Parameter(title: "Hábito") var habitoId: String
    @Parameter(title: "Feito") var feito: Bool
    @Parameter(title: "Dia") var dia: String

    init() {}

    init(habitoId: String, feito: Bool, dia: String) {
        self.habitoId = habitoId
        self.feito = feito
        self.dia = dia
    }

    func perform() async throws -> some IntentResult {
        await ServicoDia.marcar(habitoId: habitoId, feito: feito, dia: dia.isEmpty ? nil : dia)
        return .result()
    }
}

// MARK: Entradas e provedores

struct EntradaHoje: TimelineEntry {
    let date: Date
    let situacao: SituacaoDe<HojeWidget>
    let mostrarValores: Bool
}

struct EntradaHabitos: TimelineEntry {
    let date: Date
    let situacao: SituacaoDe<HabitosWidget>
}

/// Uma hora, ou a meia-noite se vier antes: o dia novo aparece na virada.
private func proximaDoDia() -> Date {
    let umaHora = Date().addingTimeInterval(60 * 60)
    let amanha = Calendar.current.startOfDay(for: Date().addingTimeInterval(24 * 60 * 60)).addingTimeInterval(60)
    return min(umaHora, amanha)
}

struct ProvedorHoje: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> EntradaHoje {
        EntradaHoje(date: .now, situacao: .ok(AmostraDia.hoje, atualizadoEm: .now, offline: false), mostrarValores: true)
    }

    func snapshot(for configuration: OpcoesValores, in context: Context) async -> EntradaHoje {
        if context.isPreview { return placeholder(in: context) }
        return EntradaHoje(date: .now, situacao: await ServicoDia.buscar("hoje", como: HojeWidget.self),
                           mostrarValores: configuration.mostrarValores)
    }

    func timeline(for configuration: OpcoesValores, in context: Context) async -> Timeline<EntradaHoje> {
        let e = EntradaHoje(date: .now, situacao: await ServicoDia.buscar("hoje", como: HojeWidget.self),
                            mostrarValores: configuration.mostrarValores)
        return Timeline(entries: [e], policy: .after(proximaDoDia()))
    }
}

struct ProvedorHabitos: TimelineProvider {
    func placeholder(in context: Context) -> EntradaHabitos {
        EntradaHabitos(date: .now, situacao: .ok(AmostraDia.habitos, atualizadoEm: .now, offline: false))
    }

    func getSnapshot(in context: Context, completion: @escaping (EntradaHabitos) -> Void) {
        if context.isPreview { completion(placeholder(in: context)); return }
        Task { completion(EntradaHabitos(date: .now, situacao: await ServicoDia.buscar("habitos", como: HabitosWidget.self))) }
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<EntradaHabitos>) -> Void) {
        Task {
            // Logo depois de um toque, o retrato guardado JÁ é o novo (ServicoDia.marcar):
            // mostra ele em vez de esperar a rede.
            let situacao: SituacaoDe<HabitosWidget>
            if let salvo = ServicoDia.guardado("habitos", como: HabitosWidget.self), Date().timeIntervalSince(salvo.1) < 20 {
                situacao = .ok(salvo.0, atualizadoEm: salvo.1, offline: false)
            } else {
                situacao = await ServicoDia.buscar("habitos", como: HabitosWidget.self)
            }
            completion(Timeline(entries: [EntradaHabitos(date: .now, situacao: situacao)], policy: .after(proximaDoDia())))
        }
    }
}

// MARK: Os widgets

struct HojeWidgetKit: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "SoraHoje", intent: OpcoesValores.self, provider: ProvedorHoje()) { entrada in
            HojeVista(entrada: entrada)
                .containerBackground(for: .widget) { FundoWidget() }
        }
        .configurationDisplayName("Hoje")
        .description("Compromissos, tarefas e contas de hoje, como no resumo da manhã.")
        .supportedFamilies([.systemMedium, .systemLarge])
        .contentMarginsDisabled()
    }
}

struct HabitosWidgetKit: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "SoraHabitos", provider: ProvedorHabitos()) { entrada in
            HabitosVista(entrada: entrada)
                .containerBackground(for: .widget) { FundoWidget() }
        }
        .configurationDisplayName("Hábitos")
        .description("Os hábitos de hoje. Toque para marcar como feito.")
        .supportedFamilies([.systemSmall, .systemMedium])
        .contentMarginsDisabled()
    }
}

// MARK: Ajudas

private let verdeSora = Color(hex: 0x61D17B)

private func horaDe(_ d: Date) -> String {
    let f = DateFormatter()
    f.dateFormat = "HH:mm"
    return f.string(from: d)
}

/// "2026-12-09" → "Quarta, 9 de dez."
private func diaPorExtenso(_ iso: String?) -> String {
    let entrada = DateFormatter()
    entrada.locale = Locale(identifier: "en_US_POSIX")
    entrada.dateFormat = "yyyy-MM-dd"
    let data = iso.flatMap { entrada.date(from: $0) } ?? Date()
    let saida = DateFormatter()
    saida.locale = Locale(identifier: "pt_BR")
    saida.dateFormat = "EEEE, d 'de' MMM"
    let t = saida.string(from: data).replacingOccurrences(of: "-feira", with: "")
    return t.prefix(1).uppercased() + t.dropFirst()
}

private func corHex(_ s: String) -> Color {
    let limpo = s.replacingOccurrences(of: "#", with: "")
    return Color(hex: UInt32(limpo, radix: 16) ?? 0x7C3AED)
}

/// Ícone vetorial pelo tipo do item (o emoji do servidor é só reserva).
private func simboloDoTipo(_ tipo: String?) -> String {
    switch tipo {
    case "compromisso": return "calendar"
    case "aniversario": return "gift"
    case "consulta": return "stethoscope"
    case "manutencao": return "wrench.and.screwdriver"
    case "tarefa": return "checklist"
    case "recorrencia": return "arrow.triangle.2.circlepath"
    case "divida": return "building.columns"
    case "fatura": return "creditcard"
    case "fechamento": return "doc.text"
    case "conta_negocio": return "briefcase"
    case "folha": return "person.2"
    default: return "circle"
    }
}

private func corDoTipo(_ tipo: String?, escuro: Bool) -> Color {
    switch tipo {
    case "compromisso": return escuro ? Color(hex: 0xC4B5FD) : Color(hex: 0x6D28D9)
    case "aniversario": return escuro ? Color(hex: 0xF9A8D4) : Color(hex: 0xBE185D)
    case "consulta", "manutencao": return escuro ? Color(hex: 0x3DD6C8) : Color(hex: 0x0F8A82)
    case "tarefa": return escuro ? Color(hex: 0x7DB8FF) : Color(hex: 0x0A64CF)
    default: return escuro ? Color(hex: 0xFFD24D) : Color(hex: 0x9A6200)
    }
}

// MARK: Hoje

struct HojeVista: View {
    let entrada: EntradaHoje
    @Environment(\.widgetFamily) private var familia

    var body: some View {
        switch entrada.situacao {
        case .ok(let h, let em, let offline):
            HojeConteudo(h: h, mostrar: entrada.mostrarValores, atualizadoEm: em, offline: offline,
                         linhas: familia == .systemLarge ? 8 : 3)
        case .desconectado: EstadoConectar()
        case .foraDoPlano: EstadoForaDoPlano()
        case .indisponivel: EstadoIndisponivel()
        }
    }
}

private struct HojeConteudo: View {
    let h: HojeWidget
    let mostrar: Bool
    let atualizadoEm: Date
    let offline: Bool
    let linhas: Int
    @Environment(\.colorScheme) private var esquema

    var body: some View {
        let escuro = esquema == .dark
        let visiveis = Array(h.itens.prefix(linhas))
        let resto = h.total - visiveis.count
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .firstTextBaseline) {
                Text(diaPorExtenso(h.dia))
                    .font(.system(size: 15, weight: .bold))
                    .lineLimit(1)
                Spacer(minLength: 6)
                if offline {
                    Label("Às \(horaDe(atualizadoEm))", systemImage: "wifi.slash")
                        .font(.system(size: 11, weight: .semibold))
                        .foregroundStyle(.secondary)
                        .labelStyle(.titleAndIcon)
                } else {
                    MarcaSora(tamanho: 16)
                }
            }
            if visiveis.isEmpty {
                Spacer(minLength: 0)
                HStack(spacing: 10) {
                    Image(systemName: "sun.max")
                        .font(.system(size: 22, weight: .semibold))
                        .foregroundStyle(verdeSora)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Nada marcado para hoje")
                            .font(.system(size: 14, weight: .semibold))
                        Text("Compromissos, tarefas e contas aparecem aqui.")
                            .font(.system(size: 12))
                            .foregroundStyle(.secondary)
                    }
                }
                Spacer(minLength: 0)
            } else {
                VStack(alignment: .leading, spacing: linhas > 3 ? 9 : 7) {
                    ForEach(visiveis) { item in
                        LinhaHoje(item: item, mostrar: mostrar, escuro: escuro)
                    }
                }
                .padding(.top, 10)
                Spacer(minLength: 0)
                if resto > 0 {
                    Text("e mais \(resto)")
                        .font(.system(size: 11.5, weight: .semibold))
                        .foregroundStyle(.secondary)
                }
            }
        }
        .padding(16)
        .widgetURL(URL(string: "https://www.forsora.com/grow/agenda"))
    }
}

private struct LinhaHoje: View {
    let item: ItemHoje
    let mostrar: Bool
    let escuro: Bool

    var body: some View {
        let cor = corDoTipo(item.tipo, escuro: escuro)
        // Valor de conta some com "Mostrar valores" desligado; a hora nunca.
        let direita: String? = item.hora ?? (item.conta && !mostrar ? (item.detalhe == nil ? nil : "•••") : item.detalhe)
        HStack(spacing: 9) {
            Image(systemName: simboloDoTipo(item.tipo))
                .font(.system(size: 11.5, weight: .semibold))
                .foregroundStyle(cor)
                .frame(width: 24, height: 24)
                .background(cor.opacity(escuro ? 0.18 : 0.12), in: RoundedRectangle(cornerRadius: 7, style: .continuous))
            Text(item.titulo)
                .font(.system(size: 13.5, weight: .semibold))
                .strikethrough(item.feito)
                .foregroundStyle(item.feito ? Color.secondary : Color.primary)
                .lineLimit(1)
            Spacer(minLength: 6)
            if let direita {
                Text(direita)
                    .font(.system(size: 12.5, weight: item.hora != nil ? .bold : .medium))
                    .monospacedDigit()
                    .foregroundStyle(item.hora != nil ? Color.primary : Color.secondary)
                    .lineLimit(1)
            }
        }
        .accessibilityElement(children: .combine)
    }
}

// MARK: Hábitos

struct HabitosVista: View {
    let entrada: EntradaHabitos
    @Environment(\.widgetFamily) private var familia

    var body: some View {
        switch entrada.situacao {
        case .ok(let h, _, let offline):
            if familia == .systemMedium {
                HabitosMedio(h: h, offline: offline)
            } else {
                HabitosPequeno(h: h, offline: offline)
            }
        case .desconectado: EstadoConectar()
        case .foraDoPlano: EstadoForaDoPlano()
        case .indisponivel: EstadoIndisponivel()
        }
    }
}

/// O anel de progresso do dia (feitos ÷ do dia).
private struct AnelHabitos: View {
    let feitos: Int
    let total: Int
    let tamanho: CGFloat

    var body: some View {
        let fracao = total > 0 ? Double(feitos) / Double(total) : 0
        let completo = total > 0 && feitos >= total
        ZStack {
            Circle().stroke(Color.primary.opacity(0.10), lineWidth: tamanho * 0.11)
            Circle()
                .trim(from: 0, to: fracao)
                .stroke(verdeSora, style: StrokeStyle(lineWidth: tamanho * 0.11, lineCap: .round))
                .rotationEffect(.degrees(-90))
            if completo {
                Image(systemName: "checkmark")
                    .font(.system(size: tamanho * 0.30, weight: .bold))
                    .foregroundStyle(verdeSora)
            } else {
                Text("\(feitos)/\(total)")
                    .font(.system(size: tamanho * 0.24, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .widgetAccentable()
            }
        }
        .frame(width: tamanho, height: tamanho)
        .accessibilityElement()
        .accessibilityLabel("\(feitos) de \(total) hábitos feitos hoje")
    }
}

private struct LinhaHabito: View {
    let h: HabitoHoje
    let dia: String

    var body: some View {
        let cor = corHex(h.cor)
        Button(intent: MarcarHabitoIntent(habitoId: h.id, feito: !h.feito, dia: dia)) {
            HStack(spacing: 8) {
                ZStack {
                    Circle()
                        .strokeBorder(h.feito ? cor : Color.primary.opacity(0.28), lineWidth: 1.8)
                        .background(Circle().fill(h.feito ? cor : Color.clear))
                    if h.feito {
                        Image(systemName: "checkmark")
                            .font(.system(size: 10, weight: .heavy))
                            .foregroundStyle(.white)
                    }
                }
                .frame(width: 22, height: 22)
                Text(h.icone).font(.system(size: 14))
                Text(h.nome)
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(h.feito ? Color.secondary : Color.primary)
                    .lineLimit(1)
                Spacer(minLength: 0)
            }
            .frame(maxWidth: .infinity, minHeight: 26, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(h.feito ? "\(h.nome), feito. Toque para desmarcar." : "\(h.nome). Toque para marcar como feito.")
    }
}

private struct VazioHabitos: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text("Nenhum hábito para hoje")
                .font(.system(size: 13.5, weight: .semibold))
            Text("Crie hábitos na aba Hábitos da ForSora.")
                .font(.system(size: 11.5))
                .foregroundStyle(.secondary)
        }
    }
}

private struct HabitosPequeno: View {
    let h: HabitosWidget
    let offline: Bool

    var body: some View {
        // Os que faltam primeiro: no pequeno cabem 3, e o feito já saiu do caminho.
        let ordem = h.habitos.filter { !$0.feito } + h.habitos.filter(\.feito)
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .center) {
                Text("Hábitos")
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(.secondary)
                Spacer(minLength: 0)
                if offline {
                    Image(systemName: "wifi.slash").font(.system(size: 11, weight: .bold)).foregroundStyle(.secondary)
                } else {
                    Text("\(h.feitos)/\(h.total)")
                        .font(.system(size: 13, weight: .bold, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(h.total > 0 && h.feitos >= h.total ? verdeSora : .primary)
                }
            }
            Spacer(minLength: 6)
            if h.total == 0 {
                VazioHabitos()
                Spacer(minLength: 0)
            } else {
                VStack(alignment: .leading, spacing: 4) {
                    ForEach(ordem.prefix(3)) { LinhaHabito(h: $0, dia: h.dia ?? "") }
                }
            }
        }
        .padding(14)
        .widgetURL(URL(string: "https://www.forsora.com/grow/habitos"))
    }
}

private struct HabitosMedio: View {
    let h: HabitosWidget
    let offline: Bool

    var body: some View {
        let completo = h.total > 0 && h.feitos >= h.total
        HStack(spacing: 14) {
            VStack(alignment: .leading, spacing: 0) {
                Text("Hábitos")
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(.secondary)
                Spacer(minLength: 6)
                AnelHabitos(feitos: h.feitos, total: h.total, tamanho: 62)
                Spacer(minLength: 6)
                Text(offline ? "Sem internet" : completo ? "Tudo feito hoje" : h.total == 0 ? "Dia livre" : "feitos hoje")
                    .font(.system(size: 12, weight: .semibold))
                    .foregroundStyle(completo ? verdeSora : .secondary)
                    .lineLimit(1)
            }
            .frame(width: 90, alignment: .leading)

            Rectangle().fill(Color.primary.opacity(0.12)).frame(width: 1)

            if h.total == 0 {
                VazioHabitos().frame(maxWidth: .infinity, alignment: .leading)
            } else {
                VStack(alignment: .leading, spacing: 5) {
                    ForEach(h.habitos.prefix(4)) { LinhaHabito(h: $0, dia: h.dia ?? "") }
                    let resto = h.total - min(4, h.habitos.count)
                    if resto > 0 {
                        Text("e mais \(resto)")
                            .font(.system(size: 11, weight: .semibold))
                            .foregroundStyle(.secondary)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .padding(16)
        .widgetURL(URL(string: "https://www.forsora.com/grow/habitos"))
    }
}

// MARK: Amostra (galeria de widgets)

enum AmostraDia {
    static let hoje = HojeWidget(
        estado: "ok", dia: nil,
        itens: [
            ItemHoje(id: "1", tipo: "compromisso", icone: "📌", titulo: "Reunião com o contador", hora: "09:30", detalhe: nil, conta: false, feito: false),
            ItemHoje(id: "2", tipo: "consulta", icone: "🩺", titulo: "Consulta: Dentista", hora: "14:00", detalhe: nil, conta: false, feito: false),
            ItemHoje(id: "3", tipo: "tarefa", icone: "☑️", titulo: "Renovar o seguro do carro", hora: nil, detalhe: nil, conta: false, feito: false),
            ItemHoje(id: "4", tipo: "recorrencia", icone: "💰", titulo: "Internet", hora: nil, detalhe: "R$ 119,90", conta: true, feito: false),
        ],
        mais: 0, total: 4)

    static let habitos = HabitosWidget(
        estado: "ok", dia: nil, feitos: 2, total: 5,
        habitos: [
            HabitoHoje(id: "a", nome: "Beber 2L de água", icone: "💧", cor: "#0EA5E9", feito: true, evitar: false),
            HabitoHoje(id: "b", nome: "Academia", icone: "💪", cor: "#F97316", feito: false, evitar: false),
            HabitoHoje(id: "c", nome: "Ler 20 minutos", icone: "📚", cor: "#7C3AED", feito: true, evitar: false),
            HabitoHoje(id: "d", nome: "Estudar inglês", icone: "🗽", cor: "#65A30D", feito: false, evitar: false),
            HabitoHoje(id: "e", nome: "Meditar", icone: "🧘", cor: "#0D9488", feito: false, evitar: false),
        ],
        mais: 0)
}
