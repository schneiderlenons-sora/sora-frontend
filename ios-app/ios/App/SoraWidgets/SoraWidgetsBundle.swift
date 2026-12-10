import WidgetKit
import SwiftUI

/// Os widgets da ForSora no iPhone.
///
/// Fase 2: os widgets com números leem o retrato da conta (ServicoResumo), com a
/// chave que o app guarda no Keychain compartilhado (ChaveWidget).
/// Fase 3: "Hoje" (o resumo da manhã) e "Hábitos" (marca feito no próprio widget),
/// em ServicoDia + WidgetsDia.
/// Fase 4: "Mês em resumo", "Meta", tela bloqueada e Central de Controle, em
/// WidgetsFase4 (num bundle à parte: um WidgetBundle só aceita até 10 itens).
@main
struct SoraWidgetsBundle: WidgetBundle {
    var body: some Widget {
        LivreWidget()
        ContasWidget()
        CartaoWidget()
        HojeWidgetKit()
        HabitosWidgetKit()
        LancarWidget()
        SoraFase4Bundle().body
    }
}
