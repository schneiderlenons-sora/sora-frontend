import UIKit
import Capacitor

// A tela do app (a mesma CAPBridgeViewController de antes) com o plugin dos
// widgets registrado. Plugin feito dentro do projeto não é achado sozinho pelo
// Capacitor — precisa ser registrado aqui (doc do Capacitor: "custom native
// iOS code"). O SceneDelegate e o Main.storyboard apontam pra esta classe.
//
// ⚠️ SEM PLUGIN DE COMPRA (dez/2026). A Apple recusou a 1.2.0 pela regra 5.6
// ("funções escondidas durante a revisão"): o build trazia o StoreKit pronto,
// o site o chamava a cada abertura e as notas diziam "sem compras no app".
// O plugin (SoraComprasPlugin.swift, commit 694f04e) só volta no build que for
// à revisão JUNTO com as assinaturas anexadas — ver docs/APPLE-COMPRAS.md.
class SoraViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(SoraWidgetPlugin())
    }
}
