#!/usr/bin/env python3
"""Valida estrutura, navegação, metadados e integridade local da Educação Luxuriosa.

Uso na raiz do repositório:
    python scripts/validar_educacao.py
Não exige dependências externas.
"""
from __future__ import annotations

from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
import sys
import re
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
EDU = ROOT / "educacao"
BASE_URL = "https://luxuriosa.com.br"

# Autodeclaração 18+ apenas em páginas cujo foco é produto/acessório íntimo.
# Conteúdo geral de saúde, prevenção, direitos e acesso a serviços permanece público.
AGE_REQUIRED_PAGES = {
    "educacao/curiosidades/a-prova-dagua.html",
    "educacao/curiosidades/materiais-dos-acessorios.html",
    "educacao/duvidas-frequentes/index.html",
    "educacao/enciclopedia/index.html",
    "educacao/enciclopedia/aneis-penianos.html",
    "educacao/enciclopedia/jogos-de-casal.html",
    "educacao/enciclopedia/masturbadores.html",
    "educacao/enciclopedia/plugs-anais.html",
    "educacao/enciclopedia/vibradores.html",
    "educacao/guias/limpeza-e-conservacao.html",
    "educacao/guias/primeiro-acessorio.html",
    "educacao/enciclopedia/acessorios-sensuais.html",
    "educacao/enciclopedia/estimulantes-intimos.html",
    "educacao/enciclopedia/lingerie.html",
    "educacao/enciclopedia/oleos-de-massagem.html",
    "educacao/enciclopedia/perfumes-sensuais.html",
    "educacao/enciclopedia/proteses-intimas.html",
}


class PageAudit(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.h1_count = 0
        self.title_open = False
        self.title_text = []
        self.description = False
        self.canonical = False
        self.sources = False
        self.related = False
        self.scripts: list[str] = []
        self.links: list[str] = []
        self.ids: set[str] = set()
        self.forbidden_media: list[str] = []

    def handle_starttag(self, tag: str, attrs) -> None:
        attrs = dict(attrs)
        if tag == "h1":
            self.h1_count += 1
        elif tag == "title":
            self.title_open = True
        elif tag == "meta" and attrs.get("name", "").lower() == "description":
            self.description = bool(attrs.get("content", "").strip())
        elif tag == "link" and "canonical" in attrs.get("rel", "").lower().split():
            self.canonical = bool(attrs.get("href", "").strip())
        elif tag == "script" and attrs.get("src"):
            self.scripts.append(attrs["src"])
        elif tag == "a" and attrs.get("href"):
            self.links.append(attrs["href"])
        elif tag in {"img", "picture", "video", "iframe", "embed", "object"}:
            self.forbidden_media.append(tag)
        if attrs.get("id"):
            self.ids.add(attrs["id"])
        if "ed-sources" in attrs.get("class", "").split():
            self.sources = True
        if "ed-related" in attrs.get("class", "").split():
            self.related = True

    def handle_endtag(self, tag: str) -> None:
        if tag == "title":
            self.title_open = False

    def handle_data(self, data: str) -> None:
        if self.title_open:
            self.title_text.append(data)


def resolve_local_link(source: Path, href: str) -> tuple[Path | None, str]:
    parsed = urlsplit(href)
    if parsed.scheme or parsed.netloc or href.startswith("//"):
        return None, ""
    raw_path = parsed.path
    if not raw_path:
        target = source
    elif raw_path.startswith("/"):
        target = ROOT / raw_path.lstrip("/")
    else:
        target = source.parent / raw_path
    if raw_path.endswith("/"):
        target = target / "index.html"
    target = target.resolve()
    try:
        target.relative_to(ROOT.resolve())
    except ValueError:
        return None, parsed.fragment
    return target, parsed.fragment


def main() -> int:
    pages = sorted(EDU.rglob("*.html"))
    errors: list[str] = []
    sitemap_path = ROOT / "sitemap.xml"
    sitemap_urls: set[str] = set()

    if sitemap_path.exists():
        try:
            xml = ET.parse(sitemap_path)
            sitemap_urls = {
                node.text.strip()
                for node in xml.getroot().iter()
                if node.tag.endswith("loc") and node.text
            }
        except ET.ParseError as error:
            errors.append(f"sitemap.xml inválido: {error}")
    else:
        errors.append("sitemap.xml ausente")

    required_modules = {
        "/educacao/temas/",
        "/educacao/enciclopedia/",
        "/educacao/curiosidades/",
        "/educacao/guias/",
        "/educacao/interatividade/",
        "/educacao/duvidas-frequentes/",
    }
    navigation_script = ROOT / "js" / "educacao.js"
    try:
        navigation_text = navigation_script.read_text(encoding="utf-8")
        for href in required_modules:
            if f'href: "{href}"' not in navigation_text:
                errors.append(f"js/educacao.js: módulo ausente na navegação global: {href}")
        required_discovery_destinations = {
            "/educacao/enciclopedia/",
            "/educacao/curiosidades/materiais-dos-acessorios.html",
            "/educacao/guias/escolher-lubrificante.html",
            "/educacao/guias/limpeza-e-conservacao.html",
            "/educacao/duvidas-frequentes/",
            "/educacao/curiosidades/",
        }
        for href in required_discovery_destinations:
            if f'href: "{href}"' not in navigation_text:
                errors.append(f"js/educacao.js: destino do assistente de descoberta ausente: {href}")
        if "setupDiscoveryAssistant();" not in navigation_text:
            errors.append("js/educacao.js: inicialização do assistente de descoberta ausente")
    except OSError as error:
        errors.append(f"js/educacao.js: não foi possível validar a navegação: {error}")

    audits: dict[Path, PageAudit] = {}
    for page in pages:
        audit = PageAudit()
        try:
            page_text = page.read_text(encoding="utf-8")
            audit.feed(page_text)
        except (OSError, UnicodeDecodeError) as error:
            errors.append(f"{page.relative_to(ROOT)}: não foi possível ler: {error}")
            continue
        audits[page] = audit

        rel = page.relative_to(ROOT)
        if audit.h1_count != 1:
            errors.append(f"{rel}: esperado exatamente 1 H1; encontrado {audit.h1_count}")
        if not "".join(audit.title_text).strip():
            errors.append(f"{rel}: título HTML ausente")
        if not audit.description:
            errors.append(f"{rel}: meta description ausente")
        if not audit.canonical:
            errors.append(f"{rel}: canonical ausente")
        if "/js/educacao.js" not in audit.scripts:
            errors.append(f"{rel}: script modular compartilhado ausente")
        age_required = rel.as_posix() in AGE_REQUIRED_PAGES
        has_age_marker = 'data-ed-age-required="true"' in page_text
        if has_age_marker != age_required:
            errors.append(f"{rel}: marcação de público adulto incompatível com a política de acesso")
        if age_required and (
            'document.documentElement.getAttribute("data-ed-age-required")' not in page_text
            or 'localStorage.getItem("lux18")' not in page_text
            or "ed-age-pending" not in page_text
        ):
            errors.append(f"{rel}: inicialização condicional da declaração 18+ ausente")
        has_adult_banner = 'class="ed-adult"' in page_text
        if has_adult_banner != age_required:
            errors.append(f"{rel}: faixa 18+ deve existir apenas nas páginas destinadas ao público adulto")
        if not age_required:
            contradictory_labels = (
                '<span>Conteúdo para maiores de 18 anos</span>',
                "Conteúdo educativo para adultos",
                "Conteúdo informativo para adultos",
            )
            for label in contradictory_labels:
                if label in page_text:
                    errors.append(f"{rel}: página pública contém rótulo adulto indevido: {label}")
        if rel.as_posix() == "educacao/index.html":
            if '<header class="header">' not in page_text or '<nav aria-label="Navegação principal da Luxuriosa">' not in page_text:
                errors.append(f"{rel}: cabeçalho global compartilhado ausente")
            if not re.search(r'<a class="brand" href="/" aria-label="Página inicial da Luxuriosa"', page_text):
                errors.append(f"{rel}: marca não retorna à página inicial da Luxuriosa")
            if page_text.count('class="ed-category-card"') != 6:
                errors.append(f"{rel}: esperado seis cards de categoria na Educação")
            discovery_options = re.findall(r'<button\b[^>]*data-discovery="([^"]+)"[^>]*>', page_text)
            expected_discovery_options = {"types", "materials", "lubricants", "care", "questions", "explore"}
            if len(discovery_options) != 6 or set(discovery_options) != expected_discovery_options:
                errors.append(f"{rel}: assistente de descoberta deve apresentar as seis opções previstas")
            for marker in (
                'id="edDiscoveryAssistant"',
                'id="edDiscoveryOptions"',
                'id="edDiscoveryResult"',
                'role="group" aria-label="Escolha um assunto para explorar"',
                'role="status" aria-live="polite"',
            ):
                if marker not in page_text:
                    errors.append(f"{rel}: componente de descoberta sem estrutura acessível: {marker}")
            for href in ("/portal/", "/experiencias/", "/educacao/", "/"):
                if f'href="{href}"' not in page_text:
                    errors.append(f"{rel}: link global ausente no cabeçalho: {href}")
        else:
            if '<summary>Explorar a biblioteca ⌄</summary>' not in page_text:
                errors.append(f"{rel}: menu de navegação da biblioteca ausente")
            if '<details class="ed-menu">' not in page_text:
                errors.append(f"{rel}: menu de navegação ausente")
            if not re.search(r'<a class="ed-brand" href="/educacao/"', page_text):
                errors.append(f"{rel}: link da marca não retorna à Educação")
        if audit.forbidden_media:
            # A página de índice da Enciclopédia pode exibir somente miniaturas
            # locais do catálogo, com texto alternativo e carregamento otimizado.
            photo_tags = re.findall(r"<img\b[^>]*>", page_text, flags=re.IGNORECASE)
            allowed_catalog_photos = (
                rel.as_posix() == "educacao/enciclopedia/index.html"
                and len(photo_tags) == 13
                and audit.forbidden_media == ["img"] * 13
                and all(
                    re.search(r"""class=["']ed-card-icon ed-card-photo["']""", tag)
                    and re.search(r"""src=["']/img/produtos/novas/[^"']+["']""", tag)
                    and re.search(r"""alt=["'][^"']+["']""", tag)
                    and re.search(r"""loading=["']lazy["']""", tag)
                    and re.search(r"""decoding=["']async["']""", tag)
                    for tag in photo_tags
                )
            )
            if not allowed_catalog_photos:
                errors.append(f"{rel}: mídia visual não permitida: {', '.join(audit.forbidden_media)}")

        if page.name != "index.html":
            if not audit.sources:
                errors.append(f"{rel}: bloco de fontes ausente")
            if not audit.related:
                errors.append(f"{rel}: bloco de leituras relacionadas ausente")

        if rel.as_posix() == "educacao/duvidas-frequentes/index.html":
            faq_items = re.findall(r'<details\b[^>]*class="[^"]*\bed-faq-item\b[^"]*"[^>]*>', page_text)
            if len(faq_items) != 20:
                errors.append(f"{rel}: esperado 20 perguntas expansíveis; encontrado {len(faq_items)}")
            if page_text.count('class="ed-faq-answer"') != 20:
                errors.append(f"{rel}: cada pergunta deve ter uma resposta identificada")
            faq_blocks = re.findall(r'<details\b[^>]*class="[^"]*\bed-faq-item\b[^"]*"[^>]*>[\s\S]*?</details>', page_text)
            related_blocks = [item for item in faq_blocks if 'class="ed-faq-related"' in item]
            if len(related_blocks) != 20:
                errors.append(f"{rel}: esperado bloco de conteúdos relacionados em cada uma das 20 respostas; encontrado {len(related_blocks)}")
            if page_text.count('role="group" aria-label="Conteúdos relacionados desta resposta"') != 20:
                errors.append(f"{rel}: cada bloco relacionado deve ter nome acessível")
            if page_text.count('class="ed-faq-related-link"') + page_text.count('class="ed-faq-related-link ed-faq-related-link--catalog"') < 35:
                errors.append(f"{rel}: quantidade de links relacionados insuficiente")
            if 'class="ed-faq-related-disclaimer"' not in page_text:
                errors.append(f"{rel}: nota explicativa dos links de catálogo ausente")
            for section_id in ("faq-escolha", "faq-uso", "faq-compra"):
                if f'id="{section_id}"' not in page_text:
                    errors.append(f"{rel}: seção temática ausente: {section_id}")
            for control_id in ("faqSearch", "faqSearchHint", "faqSearchStatus", "faqQuestions"):
                if f'id="{control_id}"' not in page_text:
                    errors.append(f"{rel}: controle de busca acessível ausente: {control_id}")
            if 'type="search"' not in page_text or 'role="status"' not in page_text:
                errors.append(f"{rel}: busca precisa de campo search e região de status acessível")
            for href in ("/faq.html", "/atendimento.html", "/educacao/guias/escolher-lubrificante.html", "/educacao/guias/limpeza-e-conservacao.html"):
                if f'href="{href}"' not in page_text:
                    errors.append(f"{rel}: link essencial ausente: {href}")
            if not audit.sources:
                errors.append(f"{rel}: bloco de fontes ausente")
            if not audit.related:
                errors.append(f"{rel}: bloco de leituras relacionadas ausente")

        if rel.as_posix() == "educacao/interatividade/index.html":
            if "/js/educacao-interatividade.js" not in audit.scripts:
                errors.append(f"{rel}: script modular da interatividade ausente")
            if '<div id="knowledgeQuiz" role="group"' not in page_text:
                errors.append(f"{rel}: quiz deve ser um grupo local, sem envio de formulário")
            if "<form" in page_text.lower():
                errors.append(f"{rel}: formulário pode expor respostas na URL; use controles locais")
            if 'id="quizResult" class="ed-result" role="status"' not in page_text:
                errors.append(f"{rel}: resultado do quiz precisa de região de status acessível")
            if not audit.sources:
                errors.append(f"{rel}: quiz deve indicar fontes para conferir as respostas")

            question_blocks = re.findall(
                r'(<fieldset\b[^>]*class="[^"]*\bed-question\b[^"]*"[^>]*>.*?</fieldset>)',
                page_text,
                flags=re.IGNORECASE | re.DOTALL,
            )
            if len(question_blocks) != 21:
                errors.append(f"{rel}: esperado quiz com 21 questões; encontrado {len(question_blocks)}")

            seen_questions: set[str] = set()
            for index, block in enumerate(question_blocks, start=1):
                legend = re.search(r'<legend[^>]*>(.*?)</legend>', block, re.IGNORECASE | re.DOTALL)
                answer = re.search(r'\bdata-answer="([^"]+)"', block, re.IGNORECASE)
                options = re.findall(
                    r'<input\b[^>]*type="radio"[^>]*value="([^"]+)"',
                    block,
                    re.IGNORECASE,
                )
                label = re.sub(r'<[^>]+>', ' ', legend.group(1)).strip() if legend else ""
                normalized = re.sub(r'\s+', ' ', label).casefold()
                if not normalized:
                    errors.append(f"{rel}: questão {index} sem enunciado")
                elif normalized in seen_questions:
                    errors.append(f"{rel}: enunciado duplicado no quiz: {label}")
                else:
                    seen_questions.add(normalized)
                if not answer or answer.group(1) not in options:
                    errors.append(f"{rel}: questão {index} sem alternativa correta válida")
                if len(options) != 3:
                    errors.append(f"{rel}: questão {index} deve apresentar três alternativas")

        canonical_url = f"{BASE_URL}/{rel.as_posix()}"
        if rel.name == "index.html":
            canonical_url = f"{BASE_URL}/{rel.parent.as_posix()}/"
        if canonical_url not in sitemap_urls:
            errors.append(f"{rel}: URL canônica não encontrada no sitemap")

    for page, audit in audits.items():
        for href in audit.links:
            target, fragment = resolve_local_link(page, href)
            if target is None:
                continue
            if not target.exists():
                errors.append(f"{page.relative_to(ROOT)}: link local quebrado: {href}")
                continue
            if fragment and target.suffix.lower() == ".html" and target in audits:
                target_audit = audits[target]
                if fragment not in target_audit.ids:
                    errors.append(f"{page.relative_to(ROOT)}: âncora não encontrada: {href}")

    print(f"Educação Luxuriosa: {len(pages)} páginas HTML verificadas.")
    if errors:
        print(f"Encontrados {len(errors)} problemas:")
        for error in errors:
            print(f"- {error}")
        return 1
    print("Estrutura, metadados, fontes, módulos, mídias e links locais: OK.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
