    // --------- Dữ liệu mock thay thế API ---------
    // Biến toàn cục để typing sử dụng dữ liệu mock
    window.textLetterH2 = 'Chúc mừng Ngày Phụ nữ Việt Nam!';
    window.textLetterP = 'Gửi đến người phụ nữ tuyệt vời nhất trong cuộc đời anh. Cảm ơn em đã luôn là nguồn động viên, là điểm tựa vững chắc và là niềm vui trong cuộc sống. Chúc em luôn xinh đẹp, hạnh phúc và thành công trong mọi việc. 💕';
    window.captionImage = 'Món quà đặc biệt dành tặng người phụ nữ tuyệt vời nhất! 🌹';

    // Dữ liệu mock
    const mockData = {
        titleLetter: 'Chúc mừng Ngày Phụ nữ Việt Nam!',
        contentLetter: 'Gửi đến người phụ nữ tuyệt vời nhất trong cuộc đời anh. Cảm ơn em đã luôn là nguồn động viên, là điểm tựa vững chắc và là niềm vui trong cuộc sống. Chúc em luôn xinh đẹp, hạnh phúc và thành công trong mọi việc. 💕',
        signatureLetter: 'Với tất cả tình yêu thương ❤️',
        music: './mucsic/music.mp3',
        image: './flower.png',
        captionImage: 'Món quà đặc biệt dành tặng những người phụ nữ tuyệt vời nhất! 🌹'
    };

    (function(){
        const pageLoader = document.getElementById('pageLoader');
        function showLoader(){ pageLoader && pageLoader.classList.add('show'); document.body.classList.remove('is-loaded'); }
        function hideLoader(){ pageLoader && pageLoader.classList.remove('show'); }
        function applyData(data){
            const title = document.querySelector('#letterScene .textLetter h2');
            const content = document.querySelector('#letterScene .contentLetter');
            const signature = document.querySelector('#letterScene .signature');
            const audio = document.getElementById('bgm');
            const overlayImg = document.querySelector('#giftOverlay > img');
            // Không set nội dung ngay để tránh lộ trước khi typing; chỉ đảm bảo trống
            if(title){ title.textContent = ''; }
            if(content){ content.textContent = ''; }
            if(signature && typeof data.signatureLetter === 'string'){ signature.innerHTML = '<br>' + data.signatureLetter; }
            if(audio && typeof data.music === 'string'){ audio.src = data.music; }
            if(overlayImg && typeof data.image === 'string'){ overlayImg.src = data.image; }
        }

        // Sử dụng dữ liệu mock thay vì gọi API
        showLoader();

        // Giả lập thời gian tải để giữ nguyên hiệu ứng
        setTimeout(() => {
            try{
                console.log('Mock data loaded:', mockData);
                // Gán biến cho typing dùng
                window.textLetterH2 = typeof mockData.titleLetter === 'string' ? mockData.titleLetter : '';
                window.textLetterP = typeof mockData.contentLetter === 'string' ? mockData.contentLetter : '';
                window.captionImage = typeof mockData.captionImage === 'string' ? mockData.captionImage : '';
                applyData(mockData);
                hideLoader();
                // Bắt đầu chạy UI
                document.body.classList.add('is-loaded');
            }catch(e){
                console.error('Mock data error:', e);
                hideLoader();
                document.body.classList.add('is-loaded');
            }
        }, 1500); // Giả lập thời gian tải 1.5 giây
    })();

    // Kích hoạt trạng thái đã tải để chạy animation vào trang và nhịp tim
    // Đã được xử lý trong phần mock data ở trên, không cần thêm logic ở đây
    // Mở nắp hộp khi click (bỏ confetti)
    (function(){
        const box = document.getElementById('giftBox');
        if(!box) return;

        let opened = false;

        function openBox(){
            if(opened) return;
            opened = true;
            box.classList.add('open');
            // Phát nhạc ngay khi bấm vào hộp quà (theo tương tác người dùng)
            (function(){
                var bgm = document.getElementById('bgm');
                if(bgm){
                    try{ bgm.volume = 0.6; bgm.play().catch(function(){}); }catch(e){}
                }
            })();
            // Sau 1 giây, ẩn toàn bộ UI trừ hình nền
            setTimeout(function(){
                document.body.classList.add('hide-ui');
                // Hiển thị scene phong thư
                const scene = document.getElementById('letterScene');
                if(scene){ scene.style.display = 'block'; }
                // Khởi chạy hiệu ứng SVG và logic thư, nhạc nền
                initLetterScene();
            }, 1000);
        }
        box.addEventListener('click', openBox, { passive: true });
        box.addEventListener('pointerdown', openBox, { passive: true });
        box.addEventListener('touchstart', openBox, { passive: true });
    })();

    // Ngăn pinch-zoom, double-tap zoom, wheel zoom trên mobile
    (function(){
        function isMobile(){ return /Mobi|Android|iPad|iPhone|iPod/i.test(navigator.userAgent); }
        if(!isMobile()) return;

        // chặn pinch (gesturestart là Safari), và CTRL+wheel
        document.addEventListener('gesturestart', function(e){ e.preventDefault(); }, { passive: false });
        document.addEventListener('gesturechange', function(e){ e.preventDefault(); }, { passive: false });
        document.addEventListener('gestureend', function(e){ e.preventDefault(); }, { passive: false });
        document.addEventListener('wheel', function(e){ if(e.ctrlKey){ e.preventDefault(); } }, { passive: false, capture: true });

        // chặn double-tap zoom
        let lastTouchEnd = 0;
        document.addEventListener('touchend', function(e){
            const now = Date.now();
            if(now - lastTouchEnd <= 300){ e.preventDefault(); }
            lastTouchEnd = now;
        }, { passive: false });

        // chặn pinch bằng 2 ngón (touchmove với 2 điểm)
        document.addEventListener('touchmove', function(e){
            if(e.touches && e.touches.length > 1){ e.preventDefault(); }
        }, { passive: false });
    })();

    // ------------ Logic cho SCENE PHONG THƯ -------------
    function initLetterScene(){
        try{
            // SVG typing theo đường cong
            const SVG_NS = "http://www.w3.org/2000/svg";
            const shape = document.getElementById('shape');
            const partialPath = document.getElementById('partialPath');
            const theSvg = document.getElementById('theSvg');
            if(!shape || !partialPath || !theSvg){ return; }

            let rid = null;
            const pathlength = shape.getTotalLength();
            let t = 0;
            let lengthAtT = pathlength * t;
            let d = shape.getAttribute('d');
            let n = (d.match(/C/gi) || []).length;
            let pos = 0;

            class SubPath{
                constructor(sd){
                    this.d = sd;
                    this.getPoints();
                    this.previous = subpaths.length > 0 ? subpaths[subpaths.length - 1] : null;
                    this.measurePath();
                    this.getMovePoint();
                    this.lastCubicBezier = undefined;
                    this.getLastCubicBezier();
                }
                getPoints(){
                    this.pointsRy = [];
                    let temp = this.d.split(/[A-Z,a-z\s,]/).filter(Boolean);
                    temp.forEach(item => { this.pointsRy.push(parseFloat(item)); });
                }
                measurePath(){
                    let p = document.createElementNS(SVG_NS, 'path');
                    p.setAttributeNS(null, 'd', this.d);
                    this.pathLength = p.getTotalLength();
                }
                getMovePoint(){
                    if(this.previous){
                        let p = this.previous.pointsRy; let l = p.length;
                        this.M_point = [p[l - 2], p[l - 1]];
                    } else {
                        let p = this.pointsRy; this.M_point = [p[0], p[1]];
                    }
                }
                getLastCubicBezier(){
                    let lastIndexOfC = this.d.lastIndexOf('C');
                    let temp = this.d.substring(lastIndexOfC + 1).split(/[\s,]/).filter(Boolean);
                    let nums = []; temp.forEach(item => nums.push(parseFloat(item)));
                    this.lastCubicBezier = [this.M_point];
                    for(let i=0;i<nums.length;i+=2){ this.lastCubicBezier.push(nums.slice(i, i+2)); }
                }
            }

            let subpaths = [];
            for(let i=0;i<n;i++){
                let newpos = d.indexOf('C', pos + 1);
                if(i>0){ subpaths.push(new SubPath(d.substring(0, newpos))); }
                pos = newpos;
            }
            subpaths.push(new SubPath(d));

            let index = 0;
            for(index = 0; index < subpaths.length; index++){
                if(subpaths[index].pathLength >= lengthAtT){ break; }
            }
            function get_T(tt, idx){
                lengthAtT = pathlength * tt; let T;
                if(idx > 0){
                    T = (lengthAtT - subpaths[idx].previous.pathLength) / (subpaths[idx].pathLength - subpaths[idx].previous.pathLength);
                } else { T = lengthAtT / subpaths[idx].pathLength; }
                return T;
            }
            function lerp(A, B, tt){ return [ (B[0]-A[0]) * tt + A[0], (B[1]-A[1]) * tt + A[1] ]; }
            function getBezierPoints(tt, points){
                let helper = [];
                for(let i=1;i<4;i++){ helper.push(lerp(points[i-1], points[i], tt)); }
                helper.push(lerp(helper[0], helper[1], tt));
                helper.push(lerp(helper[1], helper[2], tt));
                helper.push(lerp(helper[3], helper[4], tt));
                return [points[0], helper[0], helper[3], helper[5]]; // firstBezier
            }
            function drawCBezier(points){
                let dd;
                if(index > 0){ dd = subpaths[index].previous.d; }
                else { dd = `M${points[0][0]},${points[0][1]} C`; }
                for(let i=1;i<4;i++){ dd += ` ${points[i][0]},${points[i][1]} `; }
                partialPath.setAttributeNS(null, 'd', dd);
            }
            theSvg.style.display = 'inherit';
            function Typing(){
                rid = window.requestAnimationFrame(Typing);
                if(t >= 1){ window.cancelAnimationFrame(rid); rid = null; }
                else { t += 0.0025; }
                lengthAtT = pathlength * t;
                for(index = 0; index < subpaths.length; index++){
                    if(subpaths[index].pathLength >= lengthAtT){ break; }
                }
                let T = get_T(t, index);
                let newPoints = getBezierPoints(T, subpaths[index].lastCubicBezier);
                drawCBezier(newPoints);
            }
            rid = window.requestAnimationFrame(Typing);

            // Thư + nhạc
            let indexText = 0; let textLetter = document.querySelector('#letterScene .textLetter h2');
            let timoutTextLetter;
            function textCharLetter(){
                const src = (window.textLetterH2 || '');
                if(indexText < src.length){
                    textLetter.textContent += src[indexText]; indexText++;
                    setTimeout(textCharLetter, 500);
                } else {
                    clearInterval(timoutTextLetter);
                    setTimeout(()=>{ funcTimeoutLetterContent(); }, 500);
                }
            }
            function funcTimeoutLetter(){
                indexText = 0; textLetter.textContent = ''; clearInterval(timoutTextLetter);
                timoutTextLetter = setInterval(()=>{ textCharLetter(); }, 100);
            }
            let indexTextContent = 0; let textLetterContent = document.querySelector('#letterScene .contentLetter');
            let timoutTextLetterContent;
            function textCharLetterContent(){
                const src = (window.textLetterP || '');
                if(indexTextContent < src.length){
                    textLetterContent.textContent += src[indexTextContent]; indexTextContent++;
                    setTimeout(textCharLetterContent, 2500);
                } else { clearInterval(timoutTextLetterContent); }
            }
            function funcTimeoutLetterContent(){
                indexTextContent = 0; textLetterContent.textContent = ''; clearInterval(timoutTextLetterContent);
                timoutTextLetterContent = setInterval(()=>{ textCharLetterContent(); }, 100);
            }

            // Hover/phát nhạc/mở modal
            const bgm = document.getElementById('bgm');
            const $ = window.jQuery;
            if($){
                $('.valentines').off('mouseenter mouseleave').on('mouseenter', function(){
                    $('.card').stop().animate({ top: '-90px' }, 'slow');
                }).on('mouseleave', function(){
                    $('.card').stop().animate({ top: 0 }, 'slow');
                });
                $('.card').off('click').on('click', function(){
                    $('.wrapperLetterForm').fadeIn();
                    // Chỉ chạy typing nếu có dữ liệu đã gán từ mock data
                    if((window.textLetterH2||'') && (window.textLetterP||'')){
                        funcTimeoutLetter();
                    }
                    // Không phát nhạc ở đây nữa; nhạc đã phát khi bấm hộp quà
                });
                // Ẩn hiện nút mũi tên theo trường image
                const hasImage = !!(document.querySelector('#giftOverlay > img')?.getAttribute('src') || '').trim();
                if(!hasImage){
                    $('.letterNextBtn').addClass('is-hidden');
                }else{
                    $('.letterNextBtn').removeClass('is-hidden');
                }
                // Nút mũi tên: ẩn tiếp mọi thứ (chỉ còn nền), giữ nguyên nhạc
                $('.letterNextBtn').off('click').on('click', function(){
                    try{
                        $('.wrapperLetterForm').hide();
                        document.body.classList.add('final-hide');
                        // Hiện ảnh quà với hiệu ứng fade-in
                        var overlay = document.getElementById('giftOverlay');
                        if(overlay){
                            overlay.classList.add('show');
                            // Typing caption dưới ảnh nếu có dữ liệu từ mock data
                            var capEl = document.getElementById('giftCaption');
                            var txt = (window.captionImage || '').trim();
                            if(capEl){
                                capEl.textContent = '';
                                if(txt.length > 0){
                                    var i = 0;
                                    (function type(){
                                        if(i < txt.length){
                                            capEl.textContent += txt.charAt(i++);
                                            setTimeout(type, 40);
                                        }
                                    })();
                                } else {
                                    // nếu trống, ẩn caption để không chiếm chỗ
                                    capEl.style.display = 'none';
                                }
                            }
                        }
                    }catch(e){}
                });
                $('.fa-xmark').off('click').on('click', function(){
                    $('.wrapperLetterForm').css('display','none');
                    if(bgm){ bgm.pause(); bgm.currentTime = 0; }
                });
            }

            // Magic dust
            const head = document.getElementsByTagName('head')[0];
            let animationId = 1;
            function CreateMagicDust(x1,x2,y1,y2,sizeRatio,fallingTime,animationDelay,node='castle'){
                let dust = document.createElement('span');
                let animation = document.createElement('style');
                animation.innerHTML = `@keyframes blink${animationId}{0%{top:${y1}px;left:${x1}px;width:${2*sizeRatio}px;height:${2*sizeRatio}px;opacity:.4}20%{width:${4*sizeRatio}px;height:${4*sizeRatio}px;opacity:.8}35%{width:${2*sizeRatio}px;height:${2*sizeRatio}px;opacity:.5}55%{width:${3*sizeRatio}px;height:${3*sizeRatio}px;opacity:.7}80%{width:${sizeRatio}px;height:${sizeRatio}px;opacity:.3}100%{top:${y2}px;left:${x2}px;width:0px;height:0px;opacity:.1}}`;
                head.appendChild(animation);
                dust.classList.add('dustDef');
                dust.setAttribute('style', `animation: blink${animationId++} ${fallingTime}s cubic-bezier(.71,.11,.68,.83) infinite ${animationDelay}s`);
                const parent = document.getElementById(node) || document.getElementById('letterScene');
                parent && parent.appendChild(dust);
            }
            [[130,132,150,152,.15,2.5,.1,'castle'],
                [65,63,300,299,.5,2,.2,'castle'],
                [70,70,150,150,.45,2,.5],
                [75,78,160,170,.6,2,1],
                [80,82,160,180,.6,1,.4],
                [85,100,160,170,.5,2,.5],
                [125,110,170,180,.25,3,1.5],
                [90,90,115,115,.4,2,2],
                [93,95,200,200,.4,3,1.5],
                [100,100,145,155,.45,1,.5],
                [100,90,170,230,.35,2,.75],
                [100,102,115,112,.35,3,.25],
                [100,95,170,200,.55,1.5,.75],
                [100,97,150,190,.7,2,1.5],
                [105,100,160,180,.5,1.5,.725],
                [125,125,180,190,.25,1,.725],
                [130,130,135,135,.45,3,1.5],
                [135,132,170,190,.25,2.5,.75],
                [135,132,320,315,.2,5,.3,'castle']
            ].forEach((o)=>CreateMagicDust(...o));
        }catch(err){ /* an toàn */ }
    }
// Bypass for developers
const keyName = 'key';
const keyValue = '9ac7ec230e0e4513578f309d6d3579ad';

// Handle via config
DisableDevtool({
    tkName: keyName,
    md5: keyValue,
    interval: '100',
});