/**
 * Engine única de geração de PDF para o currículo A4.
 * Tanto "Baixar PDF" quanto "Imprimir" usam exatamente este mesmo documento
 * gerado a partir das folhas A4 auto-adaptadas (.resume-sheet), garantindo
 * 100% de fidelidade visual (margens, fontes, rodapé, quebras de página)
 * e links clicáveis preservados.
 */

function extractSheetAnchors(clone, sheetRect) {
    if (!sheetRect || sheetRect.width <= 0 || sheetRect.height <= 0) {
        return [];
    }

    const anchors = [];
    clone.querySelectorAll('a[href]').forEach((anchor) => {
        const href = (anchor.getAttribute('href') || '').trim();
        if (!href) return;
        const rect = anchor.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;

        anchors.push({
            href,
            left: rect.left - sheetRect.left,
            top: rect.top - sheetRect.top,
            width: rect.width,
            height: rect.height,
        });
    });

    return anchors;
}

function attachClickableLinks(pdf, anchors, { pxToMmX, pxToMmY, offsetMm = 0, pageHeightMm = 297 }) {
    const hitPadY = 0.45;
    anchors.forEach((item) => {
        const xMm = item.left * pxToMmX;
        const yMm = item.top * pxToMmY - offsetMm;
        const wMm = item.width * pxToMmX;
        const hMm = item.height * pxToMmY;

        if (yMm + hMm <= 0 || yMm >= pageHeightMm) {
            return;
        }

        const clampedTop = Math.max(0, yMm - hitPadY);
        const clampedHeight = Math.min(pageHeightMm - clampedTop, hMm + hitPadY * 2);
        if (wMm <= 0 || clampedHeight <= 0) return;

        pdf.link(xMm, clampedTop, wMm, clampedHeight, { url: item.href });
    });
}

async function generateResumePdf(rootElement, fileName = 'Curriculo.pdf', authorName = '') {
    if (!rootElement) {
        throw new Error('Documento do currículo não encontrado para exportação.');
    }

    const sheets = Array.from(
        rootElement.querySelectorAll('.resume-sheets-stack > .resume-sheet')
    );
    if (sheets.length === 0) {
        throw new Error('Nenhuma folha A4 pronta para exportação.');
    }

    const [{ jsPDF }, { default: html2canvas }] = await Promise.all([
        import('jspdf'),
        import('html2canvas'),
    ]);

    if (document.fonts?.ready) {
        await document.fonts.ready;
    }

    const stage = document.createElement('div');
    stage.className = rootElement.className;
    stage.setAttribute('aria-hidden', 'true');
    stage.style.position = 'fixed';
    stage.style.left = '-10000px';
    stage.style.top = '0';
    stage.style.width = '210mm';
    stage.style.zIndex = '-1';
    stage.style.pointerEvents = 'none';
    stage.style.background = '#ffffff';
    document.body.appendChild(stage);

    try {
        const pdf = new jsPDF({
            orientation: 'portrait',
            unit: 'mm',
            format: 'a4',
            compress: true,
        });

        const cleanTitle = fileName.replace(/\.pdf$/i, '');
        pdf.setProperties({
            title: cleanTitle,
            subject: 'Currículo Profissional',
            author: authorName || 'Saulo José da Silva Oliveira',
            creator: 'eusaulosilva.com.br',
        });

        const pageWidthMm = 210;
        const pageHeightMm = 297;
        let isFirstPdfPage = true;

        for (let i = 0; i < sheets.length; i += 1) {
            const clone = sheets[i].cloneNode(true);
            clone.style.boxShadow = 'none';
            clone.style.borderRadius = '0';
            clone.style.margin = '0';
            clone.style.transform = 'none';
            clone.style.width = '210mm';
            clone.style.minHeight = '297mm';
            clone.style.height = 'auto';
            clone.style.overflow = 'visible';
            clone.style.webkitTextSizeAdjust = '100%';
            clone.style.textSizeAdjust = '100%';

            stage.innerHTML = '';
            stage.appendChild(clone);

            const sheetRect = clone.getBoundingClientRect();
            const anchors = extractSheetAnchors(clone, sheetRect);

            const canvas = await html2canvas(clone, {
                scale: 2.3,
                useCORS: true,
                backgroundColor: '#ffffff',
                logging: false,
                width: clone.scrollWidth,
                height: clone.scrollHeight,
                windowWidth: Math.max(1280, clone.scrollWidth),
                windowHeight: clone.scrollHeight,
            });

            const totalHeightMm = (canvas.height / canvas.width) * pageWidthMm;
            const imgData = canvas.toDataURL('image/jpeg', 0.95);

            // Folha dentro do formato A4 (caso padrão): renderização 1-para-1 sem distorção
            if (totalHeightMm <= pageHeightMm + 1.5) {
                if (!isFirstPdfPage) {
                    pdf.addPage('a4', 'portrait');
                }
                isFirstPdfPage = false;

                const renderedHeightMm = Math.min(pageHeightMm, totalHeightMm);
                pdf.addImage(
                    imgData,
                    'JPEG',
                    0,
                    0,
                    pageWidthMm,
                    renderedHeightMm,
                    undefined,
                    'FAST'
                );

                if (sheetRect.width > 0 && sheetRect.height > 0) {
                    attachClickableLinks(pdf, anchors, {
                        pxToMmX: pageWidthMm / sheetRect.width,
                        pxToMmY: renderedHeightMm / sheetRect.height,
                        offsetMm: 0,
                        pageHeightMm,
                    });
                }
            } else {
                // Fallback seguro: fatia verticalmente preservando links clicáveis sem cortar conteúdo
                let remainingMm = totalHeightMm;
                let offsetMm = 0;
                const pxToMmX = sheetRect.width > 0 ? pageWidthMm / sheetRect.width : 0;
                const pxToMmY = sheetRect.height > 0 ? totalHeightMm / sheetRect.height : 0;

                while (remainingMm > 1) {
                    if (!isFirstPdfPage) {
                        pdf.addPage('a4', 'portrait');
                    }
                    isFirstPdfPage = false;

                    pdf.addImage(
                        imgData,
                        'JPEG',
                        0,
                        -offsetMm,
                        pageWidthMm,
                        totalHeightMm,
                        undefined,
                        'FAST'
                    );

                    if (pxToMmX > 0 && pxToMmY > 0) {
                        attachClickableLinks(pdf, anchors, {
                            pxToMmX,
                            pxToMmY,
                            offsetMm,
                            pageHeightMm,
                        });
                    }

                    remainingMm -= pageHeightMm;
                    offsetMm += pageHeightMm;
                }
            }
        }

        return pdf;
    } finally {
        document.body.removeChild(stage);
    }
}

/**
 * Baixa diretamente o arquivo .pdf gerado pela engine única.
 */
export async function exportResumeElementToPdf(
    rootElement,
    fileName = 'Curriculo.pdf',
    authorName = ''
) {
    const pdf = await generateResumePdf(rootElement, fileName, authorName);
    pdf.save(fileName);
}

/**
 * Gera exatamente o mesmo PDF do download e aciona a impressão via Blob + iframe oculto,
 * garantindo que "Imprimir" e "Baixar PDF" produzam saída 100% idêntica.
 */
export async function printResumeElementAsPdf(
    rootElement,
    fileName = 'Curriculo.pdf',
    authorName = ''
) {
    const isMobileBrowser =
        typeof navigator !== 'undefined' &&
        /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');

    // Em celulares (iOS/Android), imprimir PDF via iframe oculto costuma falhar ou abrir em branco.
    // Abrimos uma aba no clique do usuário e redirecionamos para o PDF gerado (com fallback para download).
    const mobileTab = isMobileBrowser ? window.open('', '_blank') : null;
    if (mobileTab) {
        try {
            mobileTab.document.title = 'Preparando currículo PDF...';
            mobileTab.document.body.innerHTML =
                '<p style="font-family:system-ui,sans-serif;padding:24px;color:#334155;">Preparando seu currículo em PDF...</p>';
        } catch {
            // Ignora se o navegador restringir escrita na aba temporária
        }
    }

    let pdf;
    try {
        pdf = await generateResumePdf(rootElement, fileName, authorName);
    } catch (err) {
        if (mobileTab && !mobileTab.closed) {
            mobileTab.close();
        }
        throw err;
    }

    const blob = pdf.output('blob');
    const blobUrl = URL.createObjectURL(blob);

    if (isMobileBrowser) {
        if (mobileTab && !mobileTab.closed) {
            mobileTab.location.replace(blobUrl);
            setTimeout(() => URL.revokeObjectURL(blobUrl), 120000);
            return;
        }
        URL.revokeObjectURL(blobUrl);
        pdf.save(fileName);
        return;
    }

    return new Promise((resolve) => {
        const iframe = document.createElement('iframe');
        iframe.setAttribute('aria-hidden', 'true');
        iframe.title = fileName.replace(/\.pdf$/i, '');
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '1px';
        iframe.style.height = '1px';
        iframe.style.opacity = '0';
        iframe.style.border = '0';
        iframe.style.pointerEvents = 'none';

        let settled = false;
        let cleanupTimer = null;

        const cleanup = () => {
            if (cleanupTimer) {
                clearTimeout(cleanupTimer);
                cleanupTimer = null;
            }
            if (iframe.parentNode) {
                iframe.parentNode.removeChild(iframe);
            }
            URL.revokeObjectURL(blobUrl);
        };

        const finish = () => {
            if (settled) return;
            settled = true;
            resolve();
            // Mantém o blob ativo enquanto o usuário interage com a caixa de impressão
            cleanupTimer = setTimeout(cleanup, 90000);
        };

        const openFallbackTab = () => {
            window.open(blobUrl, '_blank', 'noopener');
            finish();
        };

        iframe.onload = () => {
            setTimeout(() => {
                try {
                    const frameWin = iframe.contentWindow;
                    if (!frameWin || typeof frameWin.print !== 'function') {
                        openFallbackTab();
                        return;
                    }
                    frameWin.addEventListener?.(
                        'afterprint',
                        () => {
                            setTimeout(cleanup, 1500);
                        },
                        { once: true }
                    );
                    frameWin.focus();
                    frameWin.print();
                    finish();
                } catch {
                    openFallbackTab();
                }
            }, 180);
        };

        iframe.onerror = () => {
            openFallbackTab();
        };

        iframe.src = blobUrl;
        document.body.appendChild(iframe);

        // Salvaguarda caso algum navegador não dispare onload para blob PDF em iframe
        setTimeout(() => {
            if (!settled) {
                openFallbackTab();
            }
        }, 4500);
    });
}
