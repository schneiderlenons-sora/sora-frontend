import WidgetKit
import SwiftUI

/// Os widgets da ForSora no iPhone.
///
/// Fase 2: os widgets com números leem o retrato da conta (ServicoResumo), com a
/// chave que o app guarda no Keychain compartilhado (ChaveWidget).
/// Fase 3: "Hoje" (o resumo da manhã) e "Hábitos" (marca feito no próprio widget),
/// em ServicoDia + WidgetsDia.
@main
struct SoraWidgetsBundle: WidgetBundle {
    var body: some Widget {
        LivreWidget()
        ContasWidget()
        CartaoWidget()
        HojeWidgetKit()
        HabitosWidgetKit()
        LancarWidget()
    }
}
