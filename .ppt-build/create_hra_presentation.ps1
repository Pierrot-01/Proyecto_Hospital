param(
    [string]$Workspace = "C:\Users\Jhony\Desktop\semestre actual\arquitectura\Proyecto_HRH",
    [string]$Version = "v3"
)

$ErrorActionPreference = "Stop"

function Rgb([int]$r, [int]$g, [int]$b) {
    return $r + (256 * $g) + (65536 * $b)
}

$C = @{
    Bg       = Rgb 11 16 32
    Surface  = Rgb 22 30 52
    Surface2 = Rgb 30 41 68
    White    = Rgb 245 247 250
    Text     = Rgb 205 214 228
    Muted    = Rgb 139 153 176
    Teal     = Rgb 45 212 191
    Cyan     = Rgb 56 189 248
    Purple   = Rgb 139 92 246
    Green    = Rgb 52 211 153
    Orange   = Rgb 251 146 60
    Red      = Rgb 251 113 133
    Yellow   = Rgb 250 204 21
    Line     = Rgb 65 78 108
}

$buildDir = Join-Path $Workspace ".ppt-build"
$outputDir = Join-Path $Workspace "output"
$renderDir = Join-Path $buildDir ("render-" + $Version)
New-Item -ItemType Directory -Force -Path $buildDir, $outputDir, $renderDir | Out-Null

$draftPath = Join-Path $buildDir ("Proyecto_HRA_15_diapositivas_" + $Version + "_draft.pptx")
$outputPath = Join-Path $outputDir ("Proyecto_HRA_Presentacion_15_Diapositivas_" + $Version + ".pptx")

$ppt = $null
$presentation = $null

function Add-Text {
    param(
        $Slide,
        [string]$Text,
        [double]$Left,
        [double]$Top,
        [double]$Width,
        [double]$Height,
        [double]$Size = 18,
        [int]$Color = $C.Text,
        [bool]$Bold = $false,
        [int]$Align = 1,
        [string]$Font = "Aptos",
        [double]$Margin = 0
    )
    $Text = $Text.Replace('\n', "`r`n")
    $shape = $Slide.Shapes.AddTextbox(1, $Left, $Top, $Width, $Height)
    $shape.Fill.Visible = 0
    $shape.Line.Visible = 0
    $shape.TextFrame2.MarginLeft = $Margin
    $shape.TextFrame2.MarginRight = $Margin
    $shape.TextFrame2.MarginTop = $Margin
    $shape.TextFrame2.MarginBottom = $Margin
    $shape.TextFrame2.WordWrap = -1
    $shape.TextFrame2.TextRange.Text = $Text
    $shape.TextFrame2.TextRange.Font.Name = $Font
    $shape.TextFrame2.TextRange.Font.Size = $Size
    $shape.TextFrame2.TextRange.Font.Bold = $(if ($Bold) { -1 } else { 0 })
    $shape.TextFrame2.TextRange.Font.Fill.ForeColor.RGB = $Color
    $shape.TextFrame2.TextRange.ParagraphFormat.Alignment = $Align
    return $shape
}

function Add-Box {
    param(
        $Slide,
        [double]$Left,
        [double]$Top,
        [double]$Width,
        [double]$Height,
        [int]$Fill = $C.Surface,
        [int]$Line = $C.Line,
        [double]$Radius = 5,
        [double]$Transparency = 0
    )
    $shapeType = $(if ($Radius -gt 0) { 5 } else { 1 })
    $shape = $Slide.Shapes.AddShape($shapeType, $Left, $Top, $Width, $Height)
    $shape.Fill.ForeColor.RGB = $Fill
    $shape.Fill.Transparency = $Transparency
    $shape.Line.ForeColor.RGB = $Line
    $shape.Line.Weight = 1
    return $shape
}

function Add-Line {
    param($Slide, [double]$X1, [double]$Y1, [double]$X2, [double]$Y2, [int]$Color = $C.Line, [double]$Weight = 1.5, [bool]$Arrow = $false)
    $line = $Slide.Shapes.AddLine($X1, $Y1, $X2, $Y2)
    $line.Line.ForeColor.RGB = $Color
    $line.Line.Weight = $Weight
    if ($Arrow) { $line.Line.EndArrowheadStyle = 3 }
    return $line
}

function Add-ImageContain {
    param($Slide, [string]$Path, [double]$Left, [double]$Top, [double]$Width, [double]$Height)
    if (-not (Test-Path -LiteralPath $Path)) { throw "No existe la imagen: $Path" }
    $pic = $Slide.Shapes.AddPicture($Path, 0, -1, 0, 0, -1, -1)
    $pic.LockAspectRatio = -1
    $scale = [Math]::Min($Width / $pic.Width, $Height / $pic.Height)
    $pic.Width = $pic.Width * $scale
    $pic.Height = $pic.Height * $scale
    $pic.Left = $Left + (($Width - $pic.Width) / 2)
    $pic.Top = $Top + (($Height - $pic.Height) / 2)
    return $pic
}

function Set-Notes {
    param($Slide, [string]$Text)
    try {
        $placeholder = $Slide.NotesPage.Shapes.Placeholders.Item(2)
        $placeholder.TextFrame.TextRange.Text = $Text
    } catch {
        # Algunas instalaciones no exponen el marcador de notas durante la automatización.
    }
}

function Add-Title {
    param($Slide, [string]$Title, [string]$Kicker = "")
    if ($Kicker) {
        Add-Text $Slide $Kicker 44 25 500 20 10 $C.Teal $true | Out-Null
    }
    Add-Text $Slide $Title 44 48 870 46 28 $C.White $true | Out-Null
    Add-Line $Slide 44 101 916 101 $C.Line 1 | Out-Null
}

function Add-Footer {
    param($Slide, [int]$Number)
    Add-Text $Slide "Arquitectura de Software · HRA" 44 515 280 14 8 $C.Muted $false | Out-Null
    Add-Text $Slide ([string]$Number).PadLeft(2, '0') 886 511 30 18 9 $C.Muted $true 3 | Out-Null
}

function Add-SlideBase {
    param([int]$Number, [string]$Title, [string]$Kicker = "")
    $slide = $presentation.Slides.Add($presentation.Slides.Count + 1, 12)
    $slide.FollowMasterBackground = 0
    $slide.Background.Fill.ForeColor.RGB = $C.Bg
    Add-Title $slide $Title $Kicker
    Add-Footer $slide $Number
    return $slide
}

function Add-LabelValue {
    param($Slide, [string]$Label, [string]$Value, [double]$Left, [double]$Top, [double]$Width, [int]$Accent)
    Add-Text $Slide $Label $Left $Top $Width 18 10 $Accent $true | Out-Null
    Add-Text $Slide $Value $Left ($Top + 20) $Width 50 16 $C.White $true | Out-Null
}

function Add-NativeTable {
    param(
        $Slide,
        [string[]]$Headers,
        [object[]]$Rows,
        [double]$Left,
        [double]$Top,
        [double]$Width,
        [double]$Height,
        [double[]]$ColumnWidths,
        [double]$FontSize = 10,
        [int[]]$ImportantRows = @(),
        [int]$Accent = $C.Teal
    )
    $shape = $Slide.Shapes.AddTable($Rows.Count + 1, $Headers.Count, $Left, $Top, $Width, $Height)
    $table = $shape.Table
    # Use a built-in Office table style instead of painting individual cells.
    # Some PowerPoint COM versions expose a null ForeColor object for table-cell fills.
    try { $table.ApplyStyle("{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}", $true) } catch {}
    try { $table.FirstRow = -1 } catch {}
    try { $table.HorizBanding = -1 } catch {}
    for ($c = 1; $c -le $Headers.Count; $c++) {
        $table.Columns.Item($c).Width = $ColumnWidths[$c - 1]
    }
    for ($r = 1; $r -le ($Rows.Count + 1); $r++) {
        for ($c = 1; $c -le $Headers.Count; $c++) {
            $cell = $table.Cell($r, $c).Shape
            $cell.TextFrame2.MarginLeft = 5
            $cell.TextFrame2.MarginRight = 5
            $cell.TextFrame2.MarginTop = 2
            $cell.TextFrame2.MarginBottom = 2
            $cell.TextFrame2.VerticalAnchor = 3
            if ($r -eq 1) {
                $cell.TextFrame2.TextRange.Text = $Headers[$c - 1]
                $cell.TextFrame2.TextRange.Font.Name = "Aptos"
                $cell.TextFrame2.TextRange.Font.Size = $FontSize
                $cell.TextFrame2.TextRange.Font.Bold = -1
                $cell.TextFrame2.TextRange.Font.Fill.ForeColor.RGB = $C.White
                $cell.TextFrame2.TextRange.ParagraphFormat.Alignment = 1
            } else {
                $sourceRow = $Rows[$r - 2]
                $isImportant = $ImportantRows -contains ($r - 1)
                $cell.TextFrame2.TextRange.Text = [string]$sourceRow[$c - 1]
                $cell.TextFrame2.TextRange.Font.Name = "Aptos"
                $cell.TextFrame2.TextRange.Font.Size = $FontSize
                $cell.TextFrame2.TextRange.Font.Bold = $(if ($c -eq 1 -or ($isImportant -and $c -eq 2)) { -1 } else { 0 })
                $cell.TextFrame2.TextRange.Font.Fill.ForeColor.RGB = $(if ($isImportant -and $c -le 2) { $Accent } else { (Rgb 15 23 42) })
                $cell.TextFrame2.TextRange.ParagraphFormat.Alignment = 1
            }
        }
    }
    return $shape
}

function Build-V3 {
    # 01 — Portada
    $s = $presentation.Slides.Add(1, 12)
    $s.FollowMasterBackground = 0
    $s.Background.Fill.ForeColor.RGB = $C.Bg
    $bar = Add-Box $s 0 0 16 540 $C.Teal $C.Teal 0
    $bar.Line.Visible = 0
    Add-Text $s "SISTEMA HRA" 62 76 420 24 14 $C.Teal $true | Out-Null
    Add-Text $s "Gestión de citas médicas y entrega de resultados" 62 122 520 150 38 $C.White $true | Out-Null
    Add-Text $s "Análisis completo, decisiones tecnológicas, arquitectura y diseño" 62 292 500 55 18 $C.Text $false | Out-Null
    Add-Text $s "Jhony Alberto Sulca Mendoza\nArquitectura de Software · IS-488 · UNSCH" 62 420 500 48 13 $C.Muted $false | Out-Null
    Add-ImageContain $s (Join-Path $Workspace "Img\Img08.png") 620 60 285 390 | Out-Null
    Add-Text $s "15 diapositivas · duración estimada 13–14 min" 640 474 265 20 9 $C.Muted $false 3 | Out-Null
    Set-Notes $s "Tiempo sugerido: 0:20. Indicar que primero se mostrará el análisis completo y después se explicarán los elementos que más influyen en la arquitectura."

    # 02 — Problema y método
    $s = Add-SlideBase 2 "Problemática y cadena de análisis" "CONTEXTO"
    Add-Text $s "El hospital necesita gestionar citas y resultados clínicos con control de cupos, permisos por paciente, validación profesional y continuidad ante fallas externas" 44 118 872 52 17 $C.Text $false | Out-Null
    $problems = @(
        @{x=44; c=$C.Red; t="Cupos disputados"; d="Dos pacientes pueden intentar reservar el mismo horario."},
        @{x=272; c=$C.Orange; t="Datos sensibles"; d="Los resultados requieren autorización y auditoría."},
        @{x=500; c=$C.Purple; t="Servicios externos"; d="Una falla de correo no debe perder una cita."},
        @{x=728; c=$C.Cyan; t="Evolución"; d="Los cambios deben quedar aislados por módulo."}
    )
    foreach ($p in $problems) {
        Add-Line $s $p.x 205 ($p.x + 188) 205 $p.c 4 | Out-Null
        Add-Text $s $p.t $p.x 222 188 22 13 $p.c $true | Out-Null
        Add-Text $s $p.d $p.x 254 188 58 13 $C.White $false | Out-Null
    }
    Add-Text $s "Cadena aplicada" 44 344 130 18 10 $C.Teal $true | Out-Null
    $chain = @("11 Actores", "13 HU", "13 RF", "9 AC", "8 RC", "7 Drivers", "9 ADR", "9 EQ")
    for ($i=0; $i -lt $chain.Count; $i++) {
        $x = 44 + ($i * 109)
        Add-Text $s $chain[$i] $x 382 88 27 12 $(if ($i -ge 5) { $C.Purple } else { $C.White }) $true 2 | Out-Null
        if ($i -lt $chain.Count - 1) { Add-Line $s ($x + 87) 394 ($x + 106) 394 $C.Line 1.5 $true | Out-Null }
    }
    Add-Text $s "Las siguientes ocho diapositivas muestran las tablas completas. Las filas resaltadas son las que más condicionan la solución técnica." 44 445 872 32 13 $C.Muted $false | Out-Null
    Set-Notes $s "Tiempo sugerido: 1:00. Presentar los cuatro riesgos y la cadena de trazabilidad. Explicar que las tablas se muestran completas, pero la exposición oral se concentra en las filas resaltadas."

    # 03 — Actores completos
    $s = Add-SlideBase 3 "Actores identificados" "ANÁLISIS COMPLETO · 11 ACTORES"
    $actors1 = @(
        @("ACT-01", "Paciente", "Consulta disponibilidad, reserva y gestiona citas. Consulta y descarga resultados publicados."),
        @("ACT-02", "Representante", "Actúa por un paciente con permisos verificables, sin compartir credenciales."),
        @("ACT-03", "Admisión", "Registra y activa pacientes. Gestiona citas presenciales y realiza búsquedas."),
        @("ACT-04", "Laboratorio", "Registra resultados clínicos y los envía a validación profesional."),
        @("ACT-05", "Imágenes", "Registra estudios y asocia informes PDF e imágenes permitidas."),
        @("ACT-06", "Validador", "Aprueba o rechaza informes antes de su publicación al paciente.")
    )
    $actors2 = @(
        @("ACT-07", "Médico", "Consulta citas y resultados relacionados con la atención del paciente."),
        @("ACT-08", "Administrador", "Configura especialidades, profesionales, horarios, cuentas, roles y permisos."),
        @("ACT-09", "Auditor", "Consulta trazas de accesos, modificaciones e incidentes autorizados."),
        @("ACT-10", "Correo", "Envía confirmaciones de citas y avisos de resultados disponibles."),
        @("ACT-11", "Objetos", "Almacena y sirve documentos PDF e imágenes diagnósticas de forma privada.")
    )
    Add-NativeTable $s @("Código", "Actor", "Necesidad") $actors1 44 120 426 352 @(56,100,270) 10.3 @(1,2,6) $C.Cyan | Out-Null
    Add-NativeTable $s @("Código", "Actor", "Necesidad") $actors2 490 120 426 352 @(56,100,270) 10.3 @(2,3) $C.Purple | Out-Null
    Add-Text $s "Prioridad: paciente y representante por autorización; validador por seguridad clínica; administrador y auditor por gobierno." 44 482 872 22 11 $C.Muted $false | Out-Null
    Set-Notes $s "Tiempo sugerido: 0:45. Mostrar los 11 actores. Destacar paciente, representante, validador, administrador y auditor porque determinan autenticación, autorización por recurso y trazabilidad."

    # 04 — Historias completas
    $s = Add-SlideBase 4 "Historias de usuario" "ANÁLISIS COMPLETO · HU01–HU13"
    $hu1 = @(
        @("HU01", "Como paciente, quiero consultar disponibilidad por especialidad, profesional y fecha, para elegir una cita conveniente."),
        @("HU02", "Como paciente, quiero reservar, reprogramar o cancelar citas, para organizar mi atención médica."),
        @("HU03", "Como paciente, quiero consultar y descargar mis resultados publicados, para acceder sin acudir solo por documentos."),
        @("HU04", "Como agente de admisión, quiero registrar y buscar pacientes, para brindar atención asistida."),
        @("HU05", "Como personal de laboratorio, quiero registrar resultados y enviarlos a revisión profesional."),
        @("HU06", "Como personal de imágenes, quiero asociar informes PDF e imágenes representativas a estudios."),
        @("HU07", "Como validador, quiero aprobar o rechazar informes antes de su publicación.")
    )
    $hu2 = @(
        @("HU08", "Como administrador, quiero gestionar especialidades, profesionales, horarios, roles y permisos."),
        @("HU09", "Como paciente, quiero recibir avisos cuando cambie una cita o se publique un resultado."),
        @("HU10", "Como representante, quiero consultar citas y resultados del paciente sin compartir credenciales."),
        @("HU11", "Como paciente o responsable legal, quiero solicitar y gestionar una representación autorizada."),
        @("HU12", "Como paciente o responsable legal, quiero revocar una autorización de representación."),
        @("HU13", "Como auditor, quiero consultar registros de accesos y operaciones sobre información clínica.")
    )
    Add-NativeTable $s @("ID", "Historia de usuario") $hu1 44 120 426 352 @(52,374) 10.3 @(1,2,3,7) $C.Cyan | Out-Null
    Add-NativeTable $s @("ID", "Historia de usuario") $hu2 490 120 426 352 @(52,374) 10.3 @(2,3,4,5,6) $C.Purple | Out-Null
    Add-Text $s "Más influyentes: reserva concurrente, publicación validada, notificaciones, representación y auditoría." 44 482 872 22 11 $C.Muted $false | Out-Null
    Set-Notes $s "Tiempo sugerido: 0:45. No leer cada historia. Explicar que HU02, HU07, HU09, HU10–HU13 concentran concurrencia, seguridad, confiabilidad y trazabilidad."

    # 05 — RF completos
    $s = Add-SlideBase 5 "Requisitos funcionales" "ANÁLISIS COMPLETO · RF01–RF13"
    $rf1 = @(
        @("RF01", "Registrar y activar pacientes sin cuentas duplicadas."),
        @("RF02", "Autenticar y autorizar según roles y recursos asignados."),
        @("RF03", "Consultar disponibilidad por especialidad, profesional y fecha."),
        @("RF04", "Reservar cupos con prevención de doble asignación concurrente."),
        @("RF05", "Reprogramar y cancelar citas de forma consistente."),
        @("RF06", "Registrar solicitudes y resultados de laboratorio asociados al paciente."),
        @("RF07", "Adjuntar informes PDF e imágenes permitidas a estudios diagnósticos.")
    )
    $rf2 = @(
        @("RF08", "Validar y autorizar la publicación de resultados por un profesional competente."),
        @("RF09", "Consultar y descargar de forma segura los resultados publicados."),
        @("RF10", "Enviar notificaciones asíncronas de citas y resultados."),
        @("RF11", "Administrar servicios, especialidades, horarios, roles y permisos."),
        @("RF12", "Registrar auditoría de accesos y modificaciones relevantes."),
        @("RF13", "Representar pacientes con autorización verificable y revocable.")
    )
    Add-NativeTable $s @("ID", "Requisito") $rf1 44 120 426 352 @(52,374) 11 @(2,4,7) $C.Cyan | Out-Null
    Add-NativeTable $s @("ID", "Requisito") $rf2 490 120 426 352 @(52,374) 11 @(1,2,3,5,6) $C.Purple | Out-Null
    Add-Text $s "RF04, RF08–RF10, RF12 y RF13 generan las decisiones tecnológicas con mayor impacto." 44 482 872 22 11 $C.Muted $false | Out-Null
    Set-Notes $s "Tiempo sugerido: 0:45. Mostrar la trazabilidad desde historias. Resaltar RF04, RF08, RF09, RF10, RF12 y RF13 por su impacto en integridad, seguridad y confiabilidad."

    # 06 — AC completos
    $s = Add-SlideBase 6 "Atributos de calidad" "ANÁLISIS COMPLETO · AC01–AC09"
    $ac = @(
        @("AC01", "Rendimiento", "Consultas esenciales dentro de tiempos definidos con alta concurrencia."),
        @("AC02", "Escalabilidad", "Incremento progresivo de usuarios sin degradación significativa."),
        @("AC03", "Disponibilidad", "Operaciones disponibles durante el horario definido."),
        @("AC04", "Seguridad", "Datos clínicos y operaciones sensibles protegidos de accesos no autorizados."),
        @("AC05", "Integridad", "Una sola reserva confirmada por cupo y datos consistentes."),
        @("AC06", "Confiabilidad", "Fallos secundarios no invalidan operaciones principales confirmadas."),
        @("AC07", "Mantenibilidad", "Módulos con dependencias controladas y cambios aislados."),
        @("AC08", "Accesibilidad", "Interfaz responsive con criterios WCAG 2.2 AA."),
        @("AC09", "Recuperación", "Respaldos y restauración con RPO y RTO definidos.")
    )
    Add-NativeTable $s @("ID", "Atributo", "Escenario esperado") $ac 44 120 872 356 @(62,150,660) 10.5 @(4,5,6,7) $C.Teal | Out-Null
    Add-Text $s "Prioritarios: seguridad, integridad, confiabilidad y mantenibilidad. Estos cuatro cambian la estructura del sistema." 44 486 872 20 11 $C.Muted $false | Out-Null
    Set-Notes $s "Tiempo sugerido: 0:55. Presentar los nueve atributos y explicar por qué AC04–AC07 son prioritarios. Rendimiento y recuperación permanecen como drivers de soporte."

    # 07 — Restricciones completas
    $s = Add-SlideBase 7 "Restricciones del proyecto" "ANÁLISIS COMPLETO · RC01–RC08"
    $rc = @(
        @("RC01", "Aplicación web", "Acceso mediante navegadores modernos."),
        @("RC02", "Control de versiones", "Código en Git y repositorio compartido con documentación."),
        @("RC03", "Protección de datos", "Cumplimiento de la legislación peruana aplicable."),
        @("RC04", "Sin HCE integral", "No incluye historia clínica completa ni diagnóstico automático."),
        @("RC05", "Estudios iniciales", "Laboratorio, radiografía, ecografía y tomografía."),
        @("RC06", "Sin PACS/DICOM completo", "PDFs e imágenes optimizadas, sin integración PACS/DICOM."),
        @("RC07", "Sin integraciones reales", "RENIEC, SIS y HIS se simulan en esta versión."),
        @("RC08", "Atención presencial", "Se mantiene como alternativa para personas sin conectividad.")
    )
    Add-NativeTable $s @("ID", "Restricción", "Descripción") $rc 44 120 872 356 @(62,210,600) 11 @(1,3,6,7) $C.Orange | Out-Null
    Add-Text $s "RC01 orienta la interfaz. RC03 condiciona la seguridad. RC06 obliga a separar archivos. RC07 define adaptadores simulados." 44 486 872 20 11 $C.Muted $false | Out-Null
    Set-Notes $s "Tiempo sugerido: 0:45. Mostrar las ocho restricciones. Concentrarse en RC01, RC03, RC06 y RC07 porque cambian directamente las tecnologías y el alcance."

    # 08 — Drivers completos
    $s = Add-SlideBase 8 "Drivers arquitectónicos" "ANÁLISIS COMPLETO · DA01–DA07"
    $da = @(
        @("DA01", "Respuesta adecuada con alta concurrencia y crecimiento de usuarios.", "AC01, AC02", "Escalamiento, caché, conexiones y pruebas de carga."),
        @("DA02", "Una sola reserva confirmada por cupo concurrente.", "AC05", "Transacciones, unicidad e idempotencia."),
        @("DA03", "Protección de pacientes, resultados y operaciones sensibles.", "AC04", "Autenticación, autorización por recurso, cifrado y auditoría."),
        @("DA04", "PDFs e imágenes separados de datos transaccionales.", "RC06, AC01", "Almacenamiento de objetos compatible con S3."),
        @("DA05", "La falla de notificación no invalida una operación confirmada.", "AC06", "Eventos persistidos, procesamiento asíncrono y reintentos."),
        @("DA06", "Cambios de una función sin afectar módulos no relacionados.", "AC07", "Modularidad, Clean Architecture y pruebas independientes."),
        @("DA07", "Respaldos y restauración comprobables.", "AC09", "Copias, RPO, RTO y simulacros de restauración.")
    )
    Add-NativeTable $s @("ID", "Driver", "Origen", "Implicación") $da 44 118 872 362 @(56,332,108,376) 9.5 @(2,3,4,5,6) $C.Purple | Out-Null
    Add-Text $s "Drivers principales: DA02–DA06. Drivers de soporte: DA01 para capacidad y DA07 para continuidad operativa." 44 488 872 20 11 $C.Muted $false | Out-Null
    Set-Notes $s "Tiempo sugerido: 1:00. Esta tabla marca el filtro arquitectónico. Explicar que DA02–DA06 obligan a tomar decisiones concretas. DA01 y DA07 completan validación y operación."

    # 09 — ADR completas
    $s = Add-SlideBase 9 "Decisiones arquitectónicas" "ANÁLISIS COMPLETO · ADR-001–ADR-009"
    $adr = @(
        @("ADR-001", "Monolito modular + workers", "DA01, DA06", "Operación simple, transacciones directas y evolución controlada."),
        @("ADR-002", "Spring Boot + Spring Modulith", "DA06", "Límites modulares verificables y comunicación controlada."),
        @("ADR-003", "Clean Architecture", "DA06", "Reglas de negocio separadas de frameworks y servicios externos."),
        @("ADR-004", "PostgreSQL + ACID", "DA02", "Unicidad y exclusión para impedir doble reserva."),
        @("ADR-005", "Autorización por objeto + auditoría", "DA03", "Permisos sobre cada recurso y trazas de acciones sensibles."),
        @("ADR-006", "MinIO / S3 privado", "DA04", "Archivos fuera de tablas y acceso temporal autorizado."),
        @("ADR-007", "Eventos y notificación asíncrona", "DA05", "Persistencia y reintentos sin bloquear la cita."),
        @("ADR-008", "REST / OpenAPI y FHIR conceptual", "DA03, DA06", "Contratos documentados e interoperabilidad futura."),
        @("ADR-009", "k6 y observabilidad", "DA01", "Medir latencia, errores y saturación antes de escalar.")
    )
    Add-NativeTable $s @("ID", "Decisión", "Driver", "Justificación y resultado") $adr 44 116 872 366 @(72,250,112,438) 9.6 @(1,2,3,4,5,6,7) $C.Teal | Out-Null
    Add-Text $s "Las ADR-004 a ADR-007 responden directamente a los riesgos clínicos y operativos prioritarios." 44 490 872 18 11 $C.Muted $false | Out-Null
    Set-Notes $s "Tiempo sugerido: 1:00. Mostrar las nueve ADR. No leer toda la tabla. Señalar especialmente ADR-004 a ADR-007 y conectar cada una con su driver."

    # 10 — EQ completos
    $s = Add-SlideBase 10 "Escenarios de calidad" "ANÁLISIS COMPLETO · EQ-01–EQ-09"
    $eq = @(
        @("EQ-01", "Rendimiento", "p95 ≤ 3 s con 200 usuarios y menos de 1 % de errores.", "k6"),
        @("EQ-02", "Escalabilidad", "Carga progresiva de 100 a 1 000 usuarios dentro de límites.", "k6 + recursos"),
        @("EQ-03", "Disponibilidad", "Meta propuesta de 99 % durante el horario definido.", "Monitoreo"),
        @("EQ-04", "Seguridad", "Rechazar 100 % de accesos no autorizados y auditar intentos.", "Pruebas de acceso"),
        @("EQ-05", "Integridad", "100 solicitudes al mismo cupo: 1 éxito y 99 conflictos.", "k6 + PostgreSQL"),
        @("EQ-06", "Confiabilidad", "La cita queda confirmada si falla correo y el evento se reintenta.", "Caída simulada SMTP"),
        @("EQ-07", "Mantenibilidad", "Pruebas y reglas modulares aprueban después del cambio.", "Spring Modulith"),
        @("EQ-08", "Accesibilidad", "WCAG 2.2 AA y funcionamiento desde 360 px.", "Lighthouse / axe"),
        @("EQ-09", "Recuperación", "RPO y RTO medidos en un simulacro de restauración.", "Backup y restore")
    )
    Add-NativeTable $s @("ID", "Atributo", "Medida de respuesta", "Verificación") $eq 44 116 872 366 @(62,150,484,176) 9.5 @(4,5,6,7) $C.Yellow | Out-Null
    Add-Text $s "Las métricas son propuestas pendientes de validación en un entorno de prueba definido." 44 490 872 18 11 $C.Yellow $true | Out-Null
    Set-Notes $s "Tiempo sugerido: 0:55. Mostrar los nueve escenarios y aclarar que son metas propuestas. Destacar EQ-04 a EQ-07 porque verifican las decisiones prioritarias."

    # 11 — Priorización y tecnología
    $s = Add-SlideBase 11 "Elementos prioritarios y tecnologías elegidas" "SELECCIÓN A PARTIR DEL ANÁLISIS"
    $tech = @(
        @("DA02 · Integridad", "PostgreSQL 16 + Redis 7", "ACID y unicidad garantizan el cupo. Redis coordina el intento concurrente."),
        @("DA03 · Seguridad", "Spring Security + JWT + auditoría", "Control por rol y por recurso clínico, con trazabilidad de accesos."),
        @("DA04 · Archivos", "MinIO / S3", "PDFs e imágenes permanecen fuera de la base transaccional."),
        @("DA05 · Confiabilidad", "Eventos Spring Modulith + workers", "La cita se confirma y la notificación queda pendiente de reintento."),
        @("DA06 · Mantenibilidad", "Monolito modular + Clean Architecture", "Los módulos conservan límites y el dominio no depende de frameworks.")
    )
    Add-NativeTable $s @("Prioridad", "Tecnología", "Por qué responde al análisis") $tech 44 122 872 294 @(190,282,400) 11.2 @(1,2,3,4,5) $C.Teal | Out-Null
    Add-Text $s "Soporte de capacidad" 44 442 170 18 10 $C.Cyan $true | Out-Null
    Add-Text $s "k6 + Actuator + Micrometer + OpenTelemetry" 214 439 350 22 13 $C.White $true | Out-Null
    Add-Text $s "Soporte de recuperación" 585 442 170 18 10 $C.Orange $true | Out-Null
    Add-Text $s "Backups, RPO/RTO y simulacros" 760 439 156 34 12 $C.White $true | Out-Null
    Add-Text $s "Implementado ahora: Angular 18 + TypeScript con Clean Architecture y adaptadores en memoria. El backend constituye la arquitectura objetivo." 44 482 872 24 11 $C.Muted $false | Out-Null
    Set-Notes $s "Tiempo sugerido: 1:20. Esta es la explicación principal. Recorrer las cinco filas y responder: qué riesgo resuelve, qué tecnología se eligió y por qué. Diferenciar el prototipo Angular de la arquitectura objetivo del backend."

    # 12 — Arquitectura breve
    $s = Add-SlideBase 12 "Arquitectura: monolito modular con workers" "SÍNTESIS"
    Add-Text $s "Un solo despliegue mantiene simples las transacciones y la operación. Los límites modulares evitan el acoplamiento y los workers procesan tareas secundarias fuera del hilo HTTP." 44 130 305 105 17 $C.White $false | Out-Null
    Add-Text $s "Microservicios" 44 270 130 20 11 $C.Orange $true | Out-Null
    Add-Text $s "Descartados por complejidad de red, consistencia distribuida y operación injustificada para el volumen previsto." 44 298 305 74 13 $C.Text $false | Out-Null
    Add-Text $s "Monolito tradicional" 44 395 160 20 11 $C.Red $true | Out-Null
    Add-Text $s "Descartado por acoplamiento creciente y baja mantenibilidad." 44 423 305 48 13 $C.Text $false | Out-Null
    Add-ImageContain $s (Join-Path $Workspace "Img\Img02.png") 370 118 546 365 | Out-Null
    Set-Notes $s "Tiempo sugerido: 0:50. Mantener la arquitectura breve. Explicar la elección frente a microservicios y monolito tradicional."

    # 13 — Diseño y prototipo
    $s = Add-SlideBase 13 "Diseño interno y evidencia del prototipo" "CLEAN ARCHITECTURE"
    Add-ImageContain $s (Join-Path $Workspace "Img\Img04.png") 44 122 548 340 | Out-Null
    Add-Text $s "Dominio" 620 126 250 20 12 $C.Green $true | Out-Null
    Add-Text $s "Cita, Paciente, HorarioCupo y contratos sin dependencias externas." 620 154 280 46 13 $C.White $false | Out-Null
    Add-Text $s "Aplicación" 620 218 250 20 12 $C.Cyan $true | Out-Null
    Add-Text $s "ConsultarDisponibilidad, ReservarCita y CancelarCita." 620 246 280 42 13 $C.White $false | Out-Null
    Add-Text $s "Infraestructura" 620 306 250 20 12 $C.Orange $true | Out-Null
    Add-Text $s "Repositorios en memoria o HTTP, correo y RENIEC simulado." 620 334 280 44 13 $C.White $false | Out-Null
    Add-Text $s "Patrones" 620 398 250 20 12 $C.Purple $true | Out-Null
    Add-Text $s "Repository, Adapter e inversión de dependencias. app.config.ts actúa como raíz de composición." 620 426 280 58 13 $C.White $false | Out-Null
    Set-Notes $s "Tiempo sugerido: 0:50. Explicar la regla de dependencia y mostrar que el boilerplate Angular ya evidencia dominio puro, casos de uso, adaptadores e inyección."

    # 14 — C4
    $s = Add-SlideBase 14 "Modelos C4 del sistema" "CONTEXTO, CONTENEDORES, COMPONENTES Y CÓDIGO"
    $models = @(
        @{x=44; y=124; img="Img07.png"; t="Nivel 1 · Contexto"; d="Actores, sistema HRA y servicios externos."; c=$C.Cyan},
        @{x=490; y=124; img="Img08.png"; t="Nivel 2 · Contenedores"; d="SPA, backend, workers, PostgreSQL, Redis y MinIO."; c=$C.Green},
        @{x=44; y=324; img="Img09.png"; t="Nivel 3 · Componentes"; d="Módulos internos, contratos y eventos."; c=$C.Purple},
        @{x=490; y=324; img="Img10.png"; t="Nivel 4 · Código"; d="Clases, puertos y adaptadores del flujo de reserva."; c=$C.Orange}
    )
    foreach ($m in $models) {
        Add-ImageContain $s (Join-Path $Workspace ("Img\" + $m.img)) $m.x $m.y 175 138 | Out-Null
        Add-Text $s $m.t ($m.x + 193) ($m.y + 16) 220 24 12 $m.c $true | Out-Null
        Add-Text $s $m.d ($m.x + 193) ($m.y + 52) 220 60 13 $C.White $false | Out-Null
    }
    Set-Notes $s "Tiempo sugerido: 0:40. Presentar el C4 como un zoom progresivo. No leer los diagramas; indicar la pregunta que responde cada nivel."

    # 15 — Flujo crítico
    $s = Add-SlideBase 15 "Flujo crítico: reservar una cita" "CIERRE"
    $steps = @(
        @{x=44; c=$C.Cyan; t="POST /citas"; d="Solicitud validada"},
        @{x=220; c=$C.Red; t="Redis"; d="Candado SET NX EX"},
        @{x=396; c=$C.Purple; t="Dominio"; d="Crea y valida Cita"},
        @{x=572; c=$C.Green; t="PostgreSQL"; d="Transacción y unicidad"},
        @{x=748; c=$C.Orange; t="Evento"; d="Worker y reintento SMTP"}
    )
    for ($i=0; $i -lt $steps.Count; $i++) {
        $f = $steps[$i]
        Add-Box $s $f.x 142 150 76 $C.Surface $f.c 5 | Out-Null
        Add-Text $s $f.t ($f.x + 10) 157 130 24 16 $f.c $true 2 | Out-Null
        Add-Text $s $f.d ($f.x + 8) 188 134 24 10 $C.White $false 2 | Out-Null
        if ($i -lt $steps.Count - 1) { Add-Line $s ($f.x + 151) 180 ($f.x + 173) 180 $C.Line 2 $true | Out-Null }
    }
    Add-Box $s 44 280 470 150 $C.Surface2 $C.Line 5 | Out-Null
    Add-Text $s "Conflicto" 66 304 100 18 10 $C.Red $true | Out-Null
    Add-Text $s "409 cuando el candado o la unicidad detectan el cupo ocupado." 66 334 410 36 14 $C.White $false | Out-Null
    Add-Text $s "Éxito" 66 386 100 18 10 $C.Green $true | Out-Null
    Add-Text $s "201 después de persistir la cita. El aviso continúa fuera de la operación principal." 146 382 330 42 13 $C.White $false | Out-Null
    Add-Text $s "Diagrama de secuencia completo" 548 280 368 18 10 $C.Muted $true 2 | Out-Null
    Add-ImageContain $s (Join-Path $Workspace "Img\Img11.png") 548 305 368 128 | Out-Null
    Add-Text $s "Conclusión: el análisis completo permite justificar cada tecnología y verificarla con un escenario de calidad." 44 466 872 35 16 $C.White $true | Out-Null
    Set-Notes $s "Tiempo sugerido: 0:40. Cerrar recorriendo el flujo y relacionando cada paso con PostgreSQL, Redis, dominio y eventos."
}

try {
    $ppt = New-Object -ComObject PowerPoint.Application
    $presentation = $ppt.Presentations.Add()
    $presentation.PageSetup.SlideWidth = 960
    $presentation.PageSetup.SlideHeight = 540

    Build-V3
    $presentation.SaveAs($draftPath, 24)
    $presentation.Export($renderDir, "PNG", 1600, 900)
    $presentation.SaveCopyAs($outputPath, 24)
    Write-Output "DRAFT=$draftPath"
    Write-Output "OUTPUT=$outputPath"
    Write-Output "RENDER=$renderDir"
    Write-Output "SLIDES=$($presentation.Slides.Count)"
    return

    # 01 — Portada
    $s = $presentation.Slides.Add(1, 12)
    $s.FollowMasterBackground = 0
    $s.Background.Fill.ForeColor.RGB = $C.Bg
    $accent = Add-Box $s 0 0 16 540 $C.Teal $C.Teal 0
    $accent.Line.Visible = 0
    Add-Text $s "SISTEMA HRA" 62 72 410 26 14 $C.Teal $true | Out-Null
    Add-Text $s "Gestión de citas médicas y entrega de resultados" 62 118 510 150 38 $C.White $true | Out-Null
    Add-Text $s "Análisis del sistema, decisiones tecnológicas, arquitectura y diseño" 62 286 500 62 18 $C.Text $false | Out-Null
    Add-Text $s "Jhony Alberto Sulca Mendoza\nArquitectura de Software · IS-488 · UNSCH" 62 418 500 48 13 $C.Muted $false | Out-Null
    Add-ImageContain $s (Join-Path $Workspace "Img\Img08.png") 610 54 305 390 | Out-Null
    Add-Text $s "15 diapositivas · duración estimada 13–14 min" 650 475 265 20 9 $C.Muted $false 3 | Out-Null
    Set-Notes $s "Tiempo sugerido: 0:20. Presentar el proyecto y anticipar que la exposición se concentra en cómo el análisis justifica las tecnologías elegidas."

    # 02 — Problemática
    $s = Add-SlideBase 2 "Problemática y propósito del sistema" "CONTEXTO"
    Add-Text $s "El proceso hospitalario combina atención presencial, alta demanda de citas y entrega de resultados sensibles. La solución debe digitalizar el acceso sin perder control clínico ni trazabilidad." 44 120 410 100 18 $C.Text $false | Out-Null
    $risks = @(
        @{x=44; c=$C.Red; n="RIESGO 01"; t="Dos pacientes intentan tomar el mismo cupo"},
        @{x=266; c=$C.Orange; n="RIESGO 02"; t="Resultados publicados sin validación profesional"},
        @{x=488; c=$C.Purple; n="RIESGO 03"; t="Una falla de correo bloquea una cita confirmada"},
        @{x=710; c=$C.Cyan; n="RIESGO 04"; t="Un cambio técnico afecta las reglas del negocio"}
    )
    foreach ($risk in $risks) {
        Add-Text $s $risk.n $risk.x 250 190 18 10 $risk.c $true | Out-Null
        Add-Text $s $risk.t $risk.x 280 190 64 15 $C.White $true | Out-Null
    }
    Add-Line $s 60 392 894 392 $C.Line 2 | Out-Null
    $steps = @(
        @{x=60; n="01"; t="Consultar"; c=$C.Cyan},
        @{x=270; n="02"; t="Reservar"; c=$C.Teal},
        @{x=480; n="03"; t="Atender y validar"; c=$C.Purple},
        @{x=690; n="04"; t="Publicar resultados"; c=$C.Orange}
    )
    foreach ($st in $steps) {
        $dot = $s.Shapes.AddShape(9, $st.x, 378, 28, 28)
        $dot.Fill.ForeColor.RGB = $st.c; $dot.Line.Visible = 0
        Add-Text $s $st.n $st.x 384 28 14 8 $C.Bg $true 2 | Out-Null
        Add-Text $s $st.t ($st.x - 22) 418 150 30 12 $C.White $true | Out-Null
    }
    Set-Notes $s "Tiempo sugerido: 1:00. Explicar que la problemática no se limita a reservar citas. El sistema protege cupos, controla la publicación de resultados, tolera fallas secundarias y debe evolucionar sin romper el núcleo clínico."

    # 03 — Alcance y actores
    $s = Add-SlideBase 3 "Alcance funcional y actores" "ANÁLISIS"
    Add-Text $s "11 actores identificados" 44 120 310 42 25 $C.White $true | Out-Null
    Add-Text $s "9 personas y 2 servicios externos" 44 160 330 24 14 $C.Muted $false | Out-Null
    $cols = @(
        @{x=44; w=270; color=$C.Cyan; title="PACIENTE Y ACCESO"; body="Paciente\nRepresentante autorizado\nAgente de admisión"; why="Separa autoservicio, representación y atención asistida."},
        @{x=345; w=270; color=$C.Green; title="OPERACIÓN CLÍNICA"; body="Laboratorio · Imágenes\nValidador · Médico"; why="Distingue registro, revisión profesional y consulta médica."},
        @{x=646; w=270; color=$C.Purple; title="GOBIERNO Y SERVICIOS"; body="Administrador · Auditor\nCorreo · Almacenamiento de objetos"; why="Cubre configuración, trazabilidad y dependencias externas."}
    )
    foreach ($col in $cols) {
        Add-Line $s $col.x 218 ($col.x + $col.w) 218 $col.color 4 | Out-Null
        Add-Text $s $col.title $col.x 232 $col.w 20 11 $col.color $true | Out-Null
        Add-Text $s $col.body $col.x 268 $col.w 78 19 $C.White $true | Out-Null
        Add-Text $s $col.why $col.x 365 $col.w 64 13 $C.Text $false | Out-Null
    }
    Add-Text $s "Alcance inicial" 44 460 105 18 10 $C.Orange $true | Out-Null
    Add-Text $s "Citas · laboratorio · radiografía · ecografía · tomografía · resultados PDF e imágenes optimizadas" 160 458 756 25 13 $C.White $false | Out-Null
    Set-Notes $s "Tiempo sugerido: 0:45. Resaltar por qué se separan actores: representante y paciente tienen permisos distintos; laboratorio e imágenes manejan flujos diferentes; el validador evita publicar informes sin revisión."

    # 04 — Cadena de análisis
    $s = Add-SlideBase 4 "Trazabilidad del análisis" "MÉTODO"
    Add-Text $s "Cada decisión parte de una necesidad y termina en una prueba verificable" 44 118 820 34 18 $C.Text $false | Out-Null
    $flow = @(
        @{n="11"; l="Actores"; c=$C.Cyan}, @{n="13"; l="Historias"; c=$C.Cyan},
        @{n="13"; l="Requisitos"; c=$C.Teal}, @{n="9"; l="Atributos"; c=$C.Green},
        @{n="8"; l="Restricciones"; c=$C.Orange}, @{n="7"; l="Drivers"; c=$C.Purple},
        @{n="9"; l="ADRs"; c=$C.Red}, @{n="9"; l="Escenarios"; c=$C.Yellow}
    )
    $x = 44
    for ($i=0; $i -lt $flow.Count; $i++) {
        $item = $flow[$i]
        Add-Text $s $item.n $x 205 90 44 26 $item.c $true 2 | Out-Null
        Add-Text $s $item.l $x 251 90 30 11 $C.White $true 2 | Out-Null
        if ($i -lt $flow.Count - 1) { Add-Line $s ($x + 88) 225 ($x + 111) 225 $C.Line 2 $true | Out-Null }
        $x += 111
    }
    Add-Box $s 44 332 872 105 $C.Surface $C.Line 5 | Out-Null
    Add-Text $s "Criterio de selección" 66 353 180 22 12 $C.Teal $true | Out-Null
    Add-Text $s "Un atributo se convierte en driver cuando obliga a cambiar la estructura, un patrón o una tecnología. Por eso la arquitectura se concentra en integridad, seguridad, confiabilidad, rendimiento y mantenibilidad." 66 382 820 44 15 $C.Text $false | Out-Null
    Set-Notes $s "Tiempo sugerido: 1:00. Recorrer la cadena de izquierda a derecha. Mencionar ADD 3.0 como marco de razonamiento y la trazabilidad bidireccional entre historias, requisitos, drivers, decisiones y escenarios."

    # 05 — HU y RF
    $s = Add-SlideBase 5 "Funciones críticas derivadas del análisis" "HISTORIAS Y REQUISITOS"
    $items = @(
        @{x=44; color=$C.Teal; code="RF03–RF05"; title="Citas"; body="Consultar disponibilidad, reservar, reprogramar y cancelar."; tech="Angular + API REST + control transaccional"},
        @{x=266; color=$C.Cyan; code="RF06–RF09"; title="Resultados"; body="Registrar, validar, publicar y descargar informes clínicos."; tech="Flujo de aprobación + MinIO/S3"},
        @{x=488; color=$C.Purple; code="RF02 + RF13"; title="Acceso delegado"; body="Representación verificable y revocable sin compartir credenciales."; tech="JWT + autorización por recurso"},
        @{x=710; color=$C.Orange; code="RF10 + RF12"; title="Avisos y auditoría"; body="Notificaciones asíncronas y trazas de operaciones sensibles."; tech="Eventos persistidos + auditoría inmutable"}
    )
    foreach ($it in $items) {
        Add-Text $s $it.code $it.x 126 188 20 10 $it.color $true | Out-Null
        Add-Text $s $it.title $it.x 154 188 32 20 $C.White $true | Out-Null
        Add-Text $s $it.body $it.x 203 188 80 14 $C.Text $false | Out-Null
        Add-Line $s $it.x 295 ($it.x + 188) 295 $it.color 2 | Out-Null
        Add-Text $s $it.tech $it.x 311 188 62 13 $C.White $true | Out-Null
    }
    Add-Box $s 44 408 872 72 $C.Surface2 $C.Line 5 | Out-Null
    Add-Text $s "Resultado del análisis" 64 428 170 18 10 $C.Green $true | Out-Null
    Add-Text $s "13 historias de usuario generan 13 requisitos funcionales. No quedan requisitos sin actor o necesidad que los justifique." 236 424 650 34 15 $C.White $false | Out-Null
    Set-Notes $s "Tiempo sugerido: 1:00. No enumerar las 13 historias. Mostrar las cuatro capacidades que concentran el riesgo y señalar la tecnología que aparece como consecuencia de cada una."

    # 06 — Calidad y restricciones
    $s = Add-SlideBase 6 "Atributos de calidad y restricciones" "PRIORIZACIÓN"
    Add-Text $s "Los requisitos dicen qué debe hacer el sistema. Los atributos de calidad definen cómo debe responder." 44 118 850 30 17 $C.Text $false | Out-Null
    $q = @(
        @{x=44; c=$C.Red; t="INTEGRIDAD"; d="Un solo paciente obtiene un cupo disputado."},
        @{x=262; c=$C.Orange; t="SEGURIDAD"; d="Cada resultado requiere identidad, permiso y auditoría."},
        @{x=480; c=$C.Purple; t="CONFIABILIDAD"; d="El correo puede fallar sin perder la reserva."},
        @{x=698; c=$C.Cyan; t="MANTENIBILIDAD"; d="Los cambios se concentran en el módulo responsable."}
    )
    foreach ($it in $q) {
        Add-Line $s $it.x 190 ($it.x + 180) 190 $it.c 4 | Out-Null
        Add-Text $s $it.t $it.x 207 185 22 11 $it.c $true | Out-Null
        Add-Text $s $it.d $it.x 244 185 72 14 $C.White $false | Out-Null
    }
    Add-Text $s "Otros atributos" 44 341 140 18 10 $C.Muted $true | Out-Null
    Add-Text $s "Rendimiento · Escalabilidad · Disponibilidad · Accesibilidad · Recuperación" 170 338 746 25 13 $C.Text $false | Out-Null
    Add-Text $s "Restricciones que cambian el diseño" 44 390 270 20 11 $C.Orange $true | Out-Null
    Add-Text $s "Aplicación web" 44 425 150 20 13 $C.White $true | Out-Null
    Add-Text $s "Ley peruana de protección de datos" 224 425 250 20 13 $C.White $true | Out-Null
    Add-Text $s "Sin PACS/DICOM completo" 505 425 190 20 13 $C.White $true | Out-Null
    Add-Text $s "Integraciones externas simuladas en esta fase" 724 420 192 36 13 $C.White $true | Out-Null
    Set-Notes $s "Tiempo sugerido: 1:05. Destacar cuatro atributos por su impacto arquitectónico. Luego explicar que las restricciones evitan sobreingeniería: web responsiva, cumplimiento legal, archivos optimizados y servicios externos simulados en esta versión."

    # 07 — Drivers
    $s = Add-SlideBase 7 "Drivers arquitectónicos y respuesta técnica" "DE LO IMPORTANTE A LA TECNOLOGÍA"
    $drivers = @(
        @{y=124; id="DA02"; title="Cupo único bajo concurrencia"; tech="PostgreSQL ACID + unicidad + idempotencia"; c=$C.Red},
        @{y=176; id="DA03"; title="Protección de resultados"; tech="Spring Security, JWT, permisos por objeto y auditoría"; c=$C.Orange},
        @{y=228; id="DA04"; title="Documentos fuera de la BD"; tech="MinIO compatible con S3 y enlaces temporales"; c=$C.Cyan},
        @{y=280; id="DA05"; title="Falla de correo sin perder cita"; tech="Eventos persistidos, workers y reintentos"; c=$C.Purple},
        @{y=332; id="DA06"; title="Cambios aislados por módulo"; tech="Monolito modular + Clean Architecture + Spring Modulith"; c=$C.Green}
    )
    foreach ($d in $drivers) {
        Add-Text $s $d.id 44 $d.y 60 24 11 $d.c $true | Out-Null
        Add-Text $s $d.title 116 $d.y 270 24 15 $C.White $true | Out-Null
        Add-Line $s 397 ($d.y + 11) 428 ($d.y + 11) $d.c 2 $true | Out-Null
        Add-Text $s $d.tech 447 ($d.y - 1) 469 30 14 $C.Text $false | Out-Null
    }
    Add-Line $s 44 401 916 401 $C.Line 1 | Out-Null
    Add-Text $s "Drivers de soporte" 44 421 130 18 10 $C.Muted $true | Out-Null
    Add-Text $s "DA01 Rendimiento y escalabilidad: Redis, k6 y observabilidad" 184 419 365 22 13 $C.White $false | Out-Null
    Add-Text $s "DA07 Recuperación: backups, RPO/RTO y simulacros" 580 419 336 22 13 $C.White $false | Out-Null
    Set-Notes $s "Tiempo sugerido: 1:05. Esta es la diapositiva central: leer el driver, señalar la respuesta técnica y explicar que cambiar el driver cambiaría la arquitectura."

    # 08 — PostgreSQL + Redis
    $s = Add-SlideBase 8 "Integridad de cupos: PostgreSQL y Redis" "DECISIÓN TECNOLÓGICA 01"
    Add-Text $s "PostgreSQL 16" 44 126 330 36 25 $C.Cyan $true | Out-Null
    Add-Text $s "Garantía definitiva" 44 168 330 20 12 $C.Muted $true | Out-Null
    Add-Text $s "Transacciones ACID\nRestricción de unicidad por médico y horario\nConsistencia persistente ante solicitudes simultáneas" 44 205 350 110 16 $C.White $false | Out-Null
    Add-Text $s "Redis 7" 566 126 350 36 25 $C.Red $true | Out-Null
    Add-Text $s "Coordinación rápida" 566 168 330 20 12 $C.Muted $true | Out-Null
    Add-Text $s "Candado atómico SET NX EX\nReduce contención durante el intento de reserva\nCaché de agendas de alta lectura" 566 205 350 110 16 $C.White $false | Out-Null
    Add-Line $s 405 236 548 236 $C.Teal 3 $true | Out-Null
    Add-Text $s "+" 462 202 30 38 26 $C.Teal $true 2 | Out-Null
    Add-Box $s 150 354 660 94 $C.Surface2 $C.Line 5 | Out-Null
    Add-Text $s "Prueba de integridad propuesta" 176 371 270 20 11 $C.Yellow $true | Out-Null
    Add-Text $s "100 solicitudes al mismo cupo" 176 402 250 26 17 $C.White $true | Out-Null
    Add-Text $s "1 reserva confirmada" 489 402 180 26 17 $C.Green $true | Out-Null
    Add-Text $s "99 respuestas 409" 668 402 130 26 15 $C.Red $true | Out-Null
    Set-Notes $s "Tiempo sugerido: 1:05. Explicar la defensa en dos niveles: Redis reduce la carrera durante el intento; PostgreSQL conserva la garantía final. Aclarar que el escenario de 100 solicitudes es una prueba propuesta, todavía pendiente de ejecución."

    # 09 — Stack completo
    $s = Add-SlideBase 9 "Tecnologías elegidas y razón de uso" "DECISIÓN TECNOLÓGICA 02"
    $rows = @(
        @{y=124; color=$C.Cyan; area="INTERFAZ"; tech="Angular 18 + TypeScript"; why="SPA responsiva, componentes independientes y prototipo ya construido."},
        @{y=184; color=$C.Green; area="BACKEND OBJETIVO"; tech="Spring Boot 3 + Spring Modulith"; why="Ecosistema empresarial y límites modulares verificables."},
        @{y=244; color=$C.Orange; area="ARCHIVOS"; tech="MinIO / S3"; why="PDFs e imágenes privadas fuera de las tablas transaccionales."},
        @{y=304; color=$C.Purple; area="ASINCRONÍA"; tech="Eventos de dominio + workers"; why="La reserva se confirma aunque falle el servicio de correo."},
        @{y=364; color=$C.Red; area="VERIFICACIÓN"; tech="k6 + Actuator + Micrometer + OpenTelemetry"; why="Latencia, errores y saturación medidos antes de escalar."}
    )
    foreach ($r in $rows) {
        Add-Text $s $r.area 44 $r.y 175 22 10 $r.color $true | Out-Null
        Add-Text $s $r.tech 225 ($r.y - 3) 300 28 17 $C.White $true | Out-Null
        Add-Text $s $r.why 540 ($r.y - 1) 376 32 13 $C.Text $false | Out-Null
        Add-Line $s 44 ($r.y + 36) 916 ($r.y + 36) $C.Line 0.8 | Out-Null
    }
    Add-Text $s "Estado del trabajo" 44 448 125 18 10 $C.Teal $true | Out-Null
    Add-Text $s "Implementado: boilerplate Angular con Clean Architecture y adaptadores en memoria. Diseñado: backend modular y servicios de datos." 180 444 736 32 13 $C.White $false | Out-Null
    Set-Notes $s "Tiempo sugerido: 1:00. Diferenciar con claridad lo implementado de lo diseñado. El boilerplate actual demuestra Clean Architecture en Angular; Spring Boot, PostgreSQL, Redis y MinIO forman la arquitectura objetivo."

    # 10 — Escenarios
    $s = Add-SlideBase 10 "Escenarios de calidad y verificación" "EVIDENCIA ESPERADA"
    Add-Text $s "Metas propuestas, pendientes de validación en un entorno de prueba definido" 44 118 810 24 14 $C.Yellow $true | Out-Null
    $metrics = @(
        @{x=44; n="p95 ≤ 3 s"; l="200 usuarios simultáneos"; t="k6 mide latencia y errores"; c=$C.Cyan},
        @{x=266; n="1 de 100"; l="reserva válida por cupo"; t="k6 + verificación en PostgreSQL"; c=$C.Red},
        @{x=488; n="100 %"; l="intentos no autorizados rechazados"; t="Pruebas de acceso + auditoría"; c=$C.Orange},
        @{x=710; n="1 000"; l="usuarios en carga progresiva"; t="CPU, RAM y conexiones observadas"; c=$C.Purple}
    )
    foreach ($m in $metrics) {
        Add-Text $s $m.n $m.x 185 188 44 28 $m.c $true | Out-Null
        Add-Text $s $m.l $m.x 237 188 48 13 $C.White $true | Out-Null
        Add-Line $s $m.x 298 ($m.x + 188) 298 $m.c 2 | Out-Null
        Add-Text $s $m.t $m.x 316 188 50 12 $C.Text $false | Out-Null
    }
    Add-Box $s 44 406 872 63 $C.Surface $C.Line 5 | Out-Null
    Add-Text $s "También se validan" 64 424 150 18 10 $C.Green $true | Out-Null
    Add-Text $s "caída del correo · reglas entre módulos · WCAG 2.2 AA · restauración desde respaldo" 224 420 662 27 14 $C.White $false | Out-Null
    Set-Notes $s "Tiempo sugerido: 0:55. Aclarar que son umbrales propuestos, no resultados medidos. La arquitectura se considera válida cuando estos escenarios pasan con evidencia repetible."

    # 11 — Arquitectura
    $s = Add-SlideBase 11 "Arquitectura: monolito modular con workers" "SÍNTESIS"
    Add-Text $s "Por qué se escogió" 44 126 220 22 12 $C.Teal $true | Out-Null
    Add-Text $s "Un solo despliegue simplifica operación y transacciones. Los módulos preservan límites internos y los workers sacan tareas lentas del hilo HTTP." 44 160 290 110 17 $C.White $false | Out-Null
    Add-Text $s "Alternativas evaluadas" 44 300 220 22 12 $C.Orange $true | Out-Null
    Add-Text $s "Microservicios: complejidad operativa injustificada para el volumen previsto.\n\nMonolito sin módulos: alto acoplamiento y evolución costosa." 44 334 290 106 14 $C.Text $false | Out-Null
    Add-ImageContain $s (Join-Path $Workspace "Img\Img02.png") 360 120 556 360 | Out-Null
    Set-Notes $s "Tiempo sugerido: 0:50. Mantener esta parte breve. El valor del estilo es combinar operación simple, transacciones directas y límites modulares que permiten una evolución futura."

    # 12 — Clean Architecture
    $s = Add-SlideBase 12 "Diseño interno: Clean Architecture" "REGLA DE DEPENDENCIA"
    Add-ImageContain $s (Join-Path $Workspace "Img\Img04.png") 44 126 560 340 | Out-Null
    Add-Text $s "Dominio" 638 132 250 22 12 $C.Green $true | Out-Null
    Add-Text $s "Entidades, objetos de valor y contratos sin Angular, Spring ni base de datos." 638 160 260 62 14 $C.White $false | Out-Null
    Add-Text $s "Aplicación" 638 242 250 22 12 $C.Cyan $true | Out-Null
    Add-Text $s "Casos de uso que coordinan el flujo y dependen de abstracciones." 638 270 260 54 14 $C.White $false | Out-Null
    Add-Text $s "Infraestructura y presentación" 638 346 270 22 12 $C.Orange $true | Out-Null
    Add-Text $s "Adaptadores concretos y entrada HTTP. Las dependencias apuntan hacia el núcleo." 638 374 260 60 14 $C.White $false | Out-Null
    Set-Notes $s "Tiempo sugerido: 0:50. Explicar solo la regla: el dominio no conoce frameworks; infraestructura implementa contratos definidos hacia el centro. Eso permite cambiar almacenamiento o correo sin tocar la lógica clínica."

    # 13 — Diseño y prototipo
    $s = Add-SlideBase 13 "Diseño aplicado en el boilerplate Angular" "EVIDENCIA DEL PROTOTIPO"
    Add-Text $s "src/app/" 44 126 330 24 15 $C.Teal $true 1 "Cascadia Mono" | Out-Null
    $tree = "dominio/\n  modelos/  Cita · Paciente · HorarioCupo\n  contratos/  Repositorios · Notificador · Validador\n\naplicacion/\n  ConsultarDisponibilidad · ReservarCita · CancelarCita\n\ninfraestructura/\n  memoria · HTTP · correo · RENIEC simulado\n\npresentacion/  AppComponent\napp.config.ts  raíz de composición"
    Add-Text $s $tree 44 158 430 300 13 $C.Text $false 1 "Cascadia Mono" | Out-Null
    Add-Text $s "Patrones visibles" 520 130 250 24 14 $C.Purple $true | Out-Null
    Add-Text $s "Repository" 520 174 160 28 18 $C.White $true | Out-Null
    Add-Text $s "Persistencia intercambiable: memoria o API HTTP." 680 174 236 42 13 $C.Text $false | Out-Null
    Add-Text $s "Adapter" 520 240 160 28 18 $C.White $true | Out-Null
    Add-Text $s "Correo y validación de identidad quedan detrás de contratos." 680 240 236 48 13 $C.Text $false | Out-Null
    Add-Text $s "DIP / Inyección" 520 314 160 28 18 $C.White $true | Out-Null
    Add-Text $s "app.config.ts decide implementaciones sin modificar casos de uso." 680 314 236 48 13 $C.Text $false | Out-Null
    Add-Box $s 520 400 396 64 $C.Surface2 $C.Line 5 | Out-Null
    Add-Text $s "Pruebas del dominio" 540 420 150 18 10 $C.Green $true | Out-Null
    Add-Text $s "Se ejecutan sin navegador, servidor ni base de datos." 692 416 204 32 13 $C.White $false | Out-Null
    Set-Notes $s "Tiempo sugerido: 0:50. Mostrar que el diseño no quedó solo en diagramas. El prototipo Angular separa dominio, aplicación, infraestructura y presentación; app.config.ts funciona como raíz de composición."

    # 14 — C4
    $s = Add-SlideBase 14 "Modelos C4 del sistema" "DE CONTEXTO A CÓDIGO"
    $c4 = @(
        @{x=44; y=124; img="Img07.png"; lvl="NIVEL 1 · CONTEXTO"; desc="Personas, sistema HRA y servicios externos."; c=$C.Cyan},
        @{x=490; y=124; img="Img08.png"; lvl="NIVEL 2 · CONTENEDORES"; desc="SPA, backend, workers y almacenes de datos."; c=$C.Green},
        @{x=44; y=324; img="Img09.png"; lvl="NIVEL 3 · COMPONENTES"; desc="Módulos internos y sus relaciones controladas."; c=$C.Purple},
        @{x=490; y=324; img="Img10.png"; lvl="NIVEL 4 · CÓDIGO"; desc="Clases, puertos y adaptadores del flujo crítico."; c=$C.Orange}
    )
    foreach ($m in $c4) {
        Add-ImageContain $s (Join-Path $Workspace ("Img\" + $m.img)) $m.x $m.y 180 138 | Out-Null
        Add-Text $s $m.lvl ($m.x + 194) ($m.y + 12) 220 24 11 $m.c $true | Out-Null
        Add-Text $s $m.desc ($m.x + 194) ($m.y + 48) 220 62 13 $C.White $false | Out-Null
    }
    Set-Notes $s "Tiempo sugerido: 0:45. Presentar el C4 como zoom progresivo: contexto, contenedores, componentes y código. No leer los diagramas completos; indicar qué pregunta responde cada nivel."

    # 15 — Flujo crítico y cierre
    $s = Add-SlideBase 15 "Flujo crítico: reservar una cita" "CIERRE"
    $flowSteps = @(
        @{x=44; c=$C.Cyan; t="POST /citas"; d="Solicitud validada"},
        @{x=220; c=$C.Red; t="Redis"; d="Candado SET NX EX"},
        @{x=396; c=$C.Purple; t="Dominio"; d="Crea y valida Cita"},
        @{x=572; c=$C.Green; t="PostgreSQL"; d="Transacción y unicidad"},
        @{x=748; c=$C.Orange; t="Evento"; d="Worker y reintento SMTP"}
    )
    for ($i=0; $i -lt $flowSteps.Count; $i++) {
        $f = $flowSteps[$i]
        Add-Box $s $f.x 142 150 76 $C.Surface $f.c 5 | Out-Null
        Add-Text $s $f.t ($f.x + 12) 157 126 24 16 $f.c $true 2 | Out-Null
        Add-Text $s $f.d ($f.x + 10) 188 130 24 10 $C.White $false 2 | Out-Null
        if ($i -lt $flowSteps.Count - 1) { Add-Line $s ($f.x + 151) 180 ($f.x + 173) 180 $C.Line 2 $true | Out-Null }
    }
    Add-Text $s "Si el candado o la unicidad detectan conflicto" 175 244 350 20 11 $C.Red $true | Out-Null
    Add-Line $s 295 222 295 240 $C.Red 1.5 $true | Out-Null
    Add-Text $s "409 Conflict" 525 242 120 22 14 $C.Red $true | Out-Null
    Add-Box $s 44 302 470 146 $C.Surface2 $C.Line 5 | Out-Null
    Add-Text $s "Resultado esperado" 66 323 180 20 11 $C.Teal $true | Out-Null
    Add-Text $s "201 Created después de persistir la cita" 66 356 410 24 17 $C.White $true | Out-Null
    Add-Text $s "La notificación continúa fuera de la operación principal y puede reintentarse." 66 393 410 38 13 $C.Text $false | Out-Null
    Add-Text $s "Diagrama de secuencia completo" 548 302 368 18 10 $C.Muted $true 2 | Out-Null
    Add-ImageContain $s (Join-Path $Workspace "Img\Img11.png") 548 326 368 122 | Out-Null
    Add-Text $s "Cada tecnología responde a un driver verificable." 44 473 650 22 17 $C.White $true | Out-Null
    Set-Notes $s "Tiempo sugerido: 0:45. Cerrar recorriendo el flujo: petición, candado, validación, creación de dominio, persistencia y notificación. Idea final: cada tecnología se puede rastrear a un riesgo y a una prueba."

    $presentation.SaveAs($draftPath, 24)
    $presentation.Export($renderDir, "PNG", 1600, 900)
    $presentation.SaveCopyAs($outputPath, 24)

    Write-Output "DRAFT=$draftPath"
    Write-Output "OUTPUT=$outputPath"
    Write-Output "RENDER=$renderDir"
    Write-Output "SLIDES=$($presentation.Slides.Count)"
}
finally {
    if ($presentation -ne $null) { try { $presentation.Close() } catch {} }
    if ($ppt -ne $null) { try { $ppt.Quit() } catch {} }
    [System.GC]::Collect()
    [System.GC]::WaitForPendingFinalizers()
}








