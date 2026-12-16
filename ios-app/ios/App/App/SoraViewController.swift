import UIKit
import Capacitor

// A tela do app (a mesma CAPBridgeViewController de antes) com o plugin dos
// widgets registrado. Plugin feito dentro do projeto não é achado sozinho pelo
// Capacitor — precisa ser registrado aqui (doc do Capacitor: "custom native
// iOS code"). O SceneDelegate e o Main.storyboard apontam pra esta classe.
//
// ⚠️ O plugin de COMPRA (StoreKit) só existe no build que VENDE: ele e a marca
// `SoraCompras/2` (capacitor.config.json) entram juntos, e o build vai à revisão
// COM as 6 assinaturas anexadas. Sem isso a Apple recusa pela 5.6, como fez com
// a 1.2.0 — ver docs/APPLE-COMPRAS.md.
class SoraViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(SoraComprasPlugin())
        bridge?.registerPluginInstance(SoraWidgetPlugin())
    }
}
