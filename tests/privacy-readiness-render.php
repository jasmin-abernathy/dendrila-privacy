<?php
// Render the real card in an isolated fixture. No WordPress DB or external network needed.
define( 'ABSPATH', __DIR__ );
function is_ssl() { return true; }
function wp_parse_url( $url, $component ) { return parse_url( $url, $component ); }
function home_url( $path ) { return 'https://example.test' . $path; }
function admin_url( $path ) { return 'https://example.test/wp-admin/' . $path; }
function esc_html( $value ) { return htmlspecialchars( (string) $value, ENT_QUOTES, 'UTF-8' ); }
function esc_attr( $value ) { return esc_html( $value ); }
function esc_url( $value ) { return esc_html( $value ); }
require_once __DIR__ . '/../includes/class-dendrila-privacy-readiness.php';
$previous = array( 'generated_at' => '2026-12-28', 'coverage' => array( 'urls' => array( 'https://example.test/' ) ), 'analysis_model_version' => 2 );
$scan = array( 'generated_at' => '2026-12-29', 'coverage' => $previous['coverage'], 'analysis_model_version' => 2,
    'findings' => array( array( 'id' => 'hotjar' ), array( 'id' => 'matomo' ) ), 'mailing' => array( array( 'id' => 'brevo' ) ),
    'diff' => array( 'new' => array( 'Hotjar <script>alert(1)</script>' ) ) );
ob_start();
Dendrila_Privacy_Readiness::render( $scan, $previous );
$html = ob_get_clean();
if ( false !== strpos( $html, '<script>' ) || false === strpos( $html, '&lt;script&gt;' ) || false === strpos( $html, 'Nouvelles références détectées' ) ) {
    throw new RuntimeException( 'Diagnostic render escaped dynamic labels and comparison expected.' );
}
echo $html;
