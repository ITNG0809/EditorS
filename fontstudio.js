/* Font Studio 統合ファイル(fontstudio.js)。
 * 元の14ファイルを、読み込み順のまま1つにつないだもの。ここに「独自グリフ」の追加機能(custom-glyphs.js の節)を足してある。
 * 独自グリフのために既存部分へ入れた変更は、store.js(custom の検証)・font-builder.js(PUA/割り当てなしの収録・グリフ名)・app.js(タブ・カテゴリー・一覧の表示)・pixel-editor.js/vector-editor.js(見出し)だけ。
 * 検索のしかた: 「独自グリフ」「FS.Custom」で探すと、関係する箇所がすべて見つかる。
 * 直すときは、下の「======= ファイル: xxx.js =====」の見出しで探してください(目次は README.md の「Fontエディター」の節)。
 * 順番は重要: 後ろのファイルは前のファイルが作る window.FS を使います。 */

/* ============================================================
 * ===== ファイル: charsets.js (元 fontstudio-charsets.js) =====
 * ============================================================ */
;(function(){var FS=window.FS=window.FS||{};FS.CHARS={"kanji1": "亜唖娃阿哀愛挨姶逢葵茜穐悪握渥旭葦芦鯵梓圧斡扱宛姐虻飴絢綾鮎或粟袷安庵按暗案闇鞍杏以伊位依偉囲夷委威尉惟意慰易椅為畏異移維緯胃萎衣謂違遺医井亥域育郁磯一壱溢逸稲茨芋鰯允印咽員因姻引飲淫胤蔭院陰隠韻吋右宇烏羽迂雨卯鵜窺丑碓臼渦嘘唄欝蔚鰻姥厩浦瓜閏噂云運雲荏餌叡営嬰影映曳栄永泳洩瑛盈穎頴英衛詠鋭液疫益駅悦謁越閲榎厭円園堰奄宴延怨掩援沿演炎焔煙燕猿縁艶苑薗遠鉛鴛塩於汚甥凹央奥往応押旺横欧殴王翁襖鴬鴎黄岡沖荻億屋憶臆桶牡乙俺卸恩温穏音下化仮何伽価佳加可嘉夏嫁家寡科暇果架歌河火珂禍禾稼箇花苛茄荷華菓蝦課嘩貨迦過霞蚊俄峨我牙画臥芽蛾賀雅餓駕介会解回塊壊廻快怪悔恢懐戒拐改魁晦械海灰界皆絵芥蟹開階貝凱劾外咳害崖慨概涯碍蓋街該鎧骸浬馨蛙垣柿蛎鈎劃嚇各廓拡撹格核殻獲確穫覚角赫較郭閣隔革学岳楽額顎掛笠樫橿梶鰍潟割喝恰括活渇滑葛褐轄且鰹叶椛樺鞄株兜竃蒲釜鎌噛鴨栢茅萱粥刈苅瓦乾侃冠寒刊勘勧巻喚堪姦完官寛干幹患感慣憾換敢柑桓棺款歓汗漢澗潅環甘監看竿管簡緩缶翰肝艦莞観諌貫還鑑間閑関陥韓館舘丸含岸巌玩癌眼岩翫贋雁頑顔願企伎危喜器基奇嬉寄岐希幾忌揮机旗既期棋棄機帰毅気汽畿祈季稀紀徽規記貴起軌輝飢騎鬼亀偽儀妓宜戯技擬欺犠疑祇義蟻誼議掬菊鞠吉吃喫桔橘詰砧杵黍却客脚虐逆丘久仇休及吸宮弓急救朽求汲泣灸球究窮笈級糾給旧牛去居巨拒拠挙渠虚許距鋸漁禦魚亨享京供侠僑兇競共凶協匡卿叫喬境峡強彊怯恐恭挟教橋況狂狭矯胸脅興蕎郷鏡響饗驚仰凝尭暁業局曲極玉桐粁僅勤均巾錦斤欣欽琴禁禽筋緊芹菌衿襟謹近金吟銀九倶句区狗玖矩苦躯駆駈駒具愚虞喰空偶寓遇隅串櫛釧屑屈掘窟沓靴轡窪熊隈粂栗繰桑鍬勲君薫訓群軍郡卦袈祁係傾刑兄啓圭珪型契形径恵慶慧憩掲携敬景桂渓畦稽系経継繋罫茎荊蛍計詣警軽頚鶏芸迎鯨劇戟撃激隙桁傑欠決潔穴結血訣月件倹倦健兼券剣喧圏堅嫌建憲懸拳捲検権牽犬献研硯絹県肩見謙賢軒遣鍵険顕験鹸元原厳幻弦減源玄現絃舷言諺限乎個古呼固姑孤己庫弧戸故枯湖狐糊袴股胡菰虎誇跨鈷雇顧鼓五互伍午呉吾娯後御悟梧檎瑚碁語誤護醐乞鯉交佼侯候倖光公功効勾厚口向后喉坑垢好孔孝宏工巧巷幸広庚康弘恒慌抗拘控攻昂晃更杭校梗構江洪浩港溝甲皇硬稿糠紅紘絞綱耕考肯肱腔膏航荒行衡講貢購郊酵鉱砿鋼閤降項香高鴻剛劫号合壕拷濠豪轟麹克刻告国穀酷鵠黒獄漉腰甑忽惚骨狛込此頃今困坤墾婚恨懇昏昆根梱混痕紺艮魂些佐叉唆嵯左差査沙瑳砂詐鎖裟坐座挫債催再最哉塞妻宰彩才採栽歳済災采犀砕砦祭斎細菜裁載際剤在材罪財冴坂阪堺榊肴咲崎埼碕鷺作削咋搾昨朔柵窄策索錯桜鮭笹匙冊刷察拶撮擦札殺薩雑皐鯖捌錆鮫皿晒三傘参山惨撒散桟燦珊産算纂蚕讃賛酸餐斬暫残仕仔伺使刺司史嗣四士始姉姿子屍市師志思指支孜斯施旨枝止死氏獅祉私糸紙紫肢脂至視詞詩試誌諮資賜雌飼歯事似侍児字寺慈持時次滋治爾璽痔磁示而耳自蒔辞汐鹿式識鴫竺軸宍雫七叱執失嫉室悉湿漆疾質実蔀篠偲柴芝屡蕊縞舎写射捨赦斜煮社紗者謝車遮蛇邪借勺尺杓灼爵酌釈錫若寂弱惹主取守手朱殊狩珠種腫趣酒首儒受呪寿授樹綬需囚収周宗就州修愁拾洲秀秋終繍習臭舟蒐衆襲讐蹴輯週酋酬集醜什住充十従戎柔汁渋獣縦重銃叔夙宿淑祝縮粛塾熟出術述俊峻春瞬竣舜駿准循旬楯殉淳準潤盾純巡遵醇順処初所暑曙渚庶緒署書薯藷諸助叙女序徐恕鋤除傷償勝匠升召哨商唱嘗奨妾娼宵将小少尚庄床廠彰承抄招掌捷昇昌昭晶松梢樟樵沼消渉湘焼焦照症省硝礁祥称章笑粧紹肖菖蒋蕉衝裳訟証詔詳象賞醤鉦鍾鐘障鞘上丈丞乗冗剰城場壌嬢常情擾条杖浄状畳穣蒸譲醸錠嘱埴飾拭植殖燭織職色触食蝕辱尻伸信侵唇娠寝審心慎振新晋森榛浸深申疹真神秦紳臣芯薪親診身辛進針震人仁刃塵壬尋甚尽腎訊迅陣靭笥諏須酢図厨逗吹垂帥推水炊睡粋翠衰遂酔錐錘随瑞髄崇嵩数枢趨雛据杉椙菅頗雀裾澄摺寸世瀬畝是凄制勢姓征性成政整星晴棲栖正清牲生盛精聖声製西誠誓請逝醒青静斉税脆隻席惜戚斥昔析石積籍績脊責赤跡蹟碩切拙接摂折設窃節説雪絶舌蝉仙先千占宣専尖川戦扇撰栓栴泉浅洗染潜煎煽旋穿箭線繊羨腺舛船薦詮賎践選遷銭銑閃鮮前善漸然全禅繕膳糎噌塑岨措曾曽楚狙疏疎礎祖租粗素組蘇訴阻遡鼠僧創双叢倉喪壮奏爽宋層匝惣想捜掃挿掻操早曹巣槍槽漕燥争痩相窓糟総綜聡草荘葬蒼藻装走送遭鎗霜騒像増憎臓蔵贈造促側則即息捉束測足速俗属賊族続卒袖其揃存孫尊損村遜他多太汰詑唾堕妥惰打柁舵楕陀駄騨体堆対耐岱帯待怠態戴替泰滞胎腿苔袋貸退逮隊黛鯛代台大第醍題鷹滝瀧卓啄宅托択拓沢濯琢託鐸濁諾茸凧蛸只叩但達辰奪脱巽竪辿棚谷狸鱈樽誰丹単嘆坦担探旦歎淡湛炭短端箪綻耽胆蛋誕鍛団壇弾断暖檀段男談値知地弛恥智池痴稚置致蜘遅馳築畜竹筑蓄逐秩窒茶嫡着中仲宙忠抽昼柱注虫衷註酎鋳駐樗瀦猪苧著貯丁兆凋喋寵帖帳庁弔張彫徴懲挑暢朝潮牒町眺聴脹腸蝶調諜超跳銚長頂鳥勅捗直朕沈珍賃鎮陳津墜椎槌追鎚痛通塚栂掴槻佃漬柘辻蔦綴鍔椿潰坪壷嬬紬爪吊釣鶴亭低停偵剃貞呈堤定帝底庭廷弟悌抵挺提梯汀碇禎程締艇訂諦蹄逓邸鄭釘鼎泥摘擢敵滴的笛適鏑溺哲徹撤轍迭鉄典填天展店添纏甜貼転顛点伝殿澱田電兎吐堵塗妬屠徒斗杜渡登菟賭途都鍍砥砺努度土奴怒倒党冬凍刀唐塔塘套宕島嶋悼投搭東桃梼棟盗淘湯涛灯燈当痘祷等答筒糖統到董蕩藤討謄豆踏逃透鐙陶頭騰闘働動同堂導憧撞洞瞳童胴萄道銅峠鴇匿得徳涜特督禿篤毒独読栃橡凸突椴届鳶苫寅酉瀞噸屯惇敦沌豚遁頓呑曇鈍奈那内乍凪薙謎灘捺鍋楢馴縄畷南楠軟難汝二尼弐迩匂賑肉虹廿日乳入如尿韮任妊忍認濡禰祢寧葱猫熱年念捻撚燃粘乃廼之埜嚢悩濃納能脳膿農覗蚤巴把播覇杷波派琶破婆罵芭馬俳廃拝排敗杯盃牌背肺輩配倍培媒梅楳煤狽買売賠陪這蝿秤矧萩伯剥博拍柏泊白箔粕舶薄迫曝漠爆縛莫駁麦函箱硲箸肇筈櫨幡肌畑畠八鉢溌発醗髪伐罰抜筏閥鳩噺塙蛤隼伴判半反叛帆搬斑板氾汎版犯班畔繁般藩販範釆煩頒飯挽晩番盤磐蕃蛮匪卑否妃庇彼悲扉批披斐比泌疲皮碑秘緋罷肥被誹費避非飛樋簸備尾微枇毘琵眉美鼻柊稗匹疋髭彦膝菱肘弼必畢筆逼桧姫媛紐百謬俵彪標氷漂瓢票表評豹廟描病秒苗錨鋲蒜蛭鰭品彬斌浜瀕貧賓頻敏瓶不付埠夫婦富冨布府怖扶敷斧普浮父符腐膚芙譜負賦赴阜附侮撫武舞葡蕪部封楓風葺蕗伏副復幅服福腹複覆淵弗払沸仏物鮒分吻噴墳憤扮焚奮粉糞紛雰文聞丙併兵塀幣平弊柄並蔽閉陛米頁僻壁癖碧別瞥蔑箆偏変片篇編辺返遍便勉娩弁鞭保舗鋪圃捕歩甫補輔穂募墓慕戊暮母簿菩倣俸包呆報奉宝峰峯崩庖抱捧放方朋法泡烹砲縫胞芳萌蓬蜂褒訪豊邦鋒飽鳳鵬乏亡傍剖坊妨帽忘忙房暴望某棒冒紡肪膨謀貌貿鉾防吠頬北僕卜墨撲朴牧睦穆釦勃没殆堀幌奔本翻凡盆摩磨魔麻埋妹昧枚毎哩槙幕膜枕鮪柾鱒桝亦俣又抹末沫迄侭繭麿万慢満漫蔓味未魅巳箕岬密蜜湊蓑稔脈妙粍民眠務夢無牟矛霧鵡椋婿娘冥名命明盟迷銘鳴姪牝滅免棉綿緬面麺摸模茂妄孟毛猛盲網耗蒙儲木黙目杢勿餅尤戻籾貰問悶紋門匁也冶夜爺耶野弥矢厄役約薬訳躍靖柳薮鑓愉愈油癒諭輸唯佑優勇友宥幽悠憂揖有柚湧涌猶猷由祐裕誘遊邑郵雄融夕予余与誉輿預傭幼妖容庸揚揺擁曜楊様洋溶熔用窯羊耀葉蓉要謡踊遥陽養慾抑欲沃浴翌翼淀羅螺裸来莱頼雷洛絡落酪乱卵嵐欄濫藍蘭覧利吏履李梨理璃痢裏裡里離陸律率立葎掠略劉流溜琉留硫粒隆竜龍侶慮旅虜了亮僚両凌寮料梁涼猟療瞭稜糧良諒遼量陵領力緑倫厘林淋燐琳臨輪隣鱗麟瑠塁涙累類令伶例冷励嶺怜玲礼苓鈴隷零霊麗齢暦歴列劣烈裂廉恋憐漣煉簾練聯蓮連錬呂魯櫓炉賂路露労婁廊弄朗楼榔浪漏牢狼篭老聾蝋郎六麓禄肋録論倭和話歪賄脇惑枠鷲亙亘鰐詫藁蕨椀湾碗腕", "kanji2": "弌丐丕个丱丶丼丿乂乖乘亂亅豫亊舒弍于亞亟亠亢亰亳亶从仍仄仆仂仗仞仭仟价伉佚估佛佝佗佇佶侈侏侘佻佩佰侑佯來侖儘俔俟俎俘俛俑俚俐俤俥倚倨倔倪倥倅伜俶倡倩倬俾俯們倆偃假會偕偐偈做偖偬偸傀傚傅傴傲僉僊傳僂僖僞僥僭僣僮價僵儉儁儂儖儕儔儚儡儺儷儼儻儿兀兒兌兔兢竸兩兪兮冀冂囘册冉冏冑冓冕冖冤冦冢冩冪冫决冱冲冰况冽凅凉凛几處凩凭凰凵凾刄刋刔刎刧刪刮刳刹剏剄剋剌剞剔剪剴剩剳剿剽劍劔劒剱劈劑辨辧劬劭劼劵勁勍勗勞勣勦飭勠勳勵勸勹匆匈甸匍匐匏匕匚匣匯匱匳匸區卆卅丗卉卍凖卞卩卮夘卻卷厂厖厠厦厥厮厰厶參簒雙叟曼燮叮叨叭叺吁吽呀听吭吼吮吶吩吝呎咏呵咎呟呱呷呰咒呻咀呶咄咐咆哇咢咸咥咬哄哈咨咫哂咤咾咼哘哥哦唏唔哽哮哭哺哢唹啀啣啌售啜啅啖啗唸唳啝喙喀咯喊喟啻啾喘喞單啼喃喩喇喨嗚嗅嗟嗄嗜嗤嗔嘔嗷嘖嗾嗽嘛嗹噎噐營嘴嘶嘲嘸噫噤嘯噬噪嚆嚀嚊嚠嚔嚏嚥嚮嚶嚴囂嚼囁囃囀囈囎囑囓囗囮囹圀囿圄圉圈國圍圓團圖嗇圜圦圷圸坎圻址坏坩埀垈坡坿垉垓垠垳垤垪垰埃埆埔埒埓堊埖埣堋堙堝塲堡塢塋塰毀塒堽塹墅墹墟墫墺壞墻墸墮壅壓壑壗壙壘壥壜壤壟壯壺壹壻壼壽夂夊夐夛梦夥夬夭夲夸夾竒奕奐奎奚奘奢奠奧奬奩奸妁妝佞侫妣妲姆姨姜妍姙姚娥娟娑娜娉娚婀婬婉娵娶婢婪媚媼媾嫋嫂媽嫣嫗嫦嫩嫖嫺嫻嬌嬋嬖嬲嫐嬪嬶嬾孃孅孀孑孕孚孛孥孩孰孳孵學斈孺宀它宦宸寃寇寉寔寐寤實寢寞寥寫寰寶寳尅將專對尓尠尢尨尸尹屁屆屎屓屐屏孱屬屮乢屶屹岌岑岔妛岫岻岶岼岷峅岾峇峙峩峽峺峭嶌峪崋崕崗嵜崟崛崑崔崢崚崙崘嵌嵒嵎嵋嵬嵳嵶嶇嶄嶂嶢嶝嶬嶮嶽嶐嶷嶼巉巍巓巒巖巛巫已巵帋帚帙帑帛帶帷幄幃幀幎幗幔幟幢幤幇幵并幺麼广庠廁廂廈廐廏廖廣廝廚廛廢廡廨廩廬廱廳廰廴廸廾弃弉彝彜弋弑弖弩弭弸彁彈彌彎弯彑彖彗彙彡彭彳彷徃徂彿徊很徑徇從徙徘徠徨徭徼忖忻忤忸忱忝悳忿怡恠怙怐怩怎怱怛怕怫怦怏怺恚恁恪恷恟恊恆恍恣恃恤恂恬恫恙悁悍惧悃悚悄悛悖悗悒悧悋惡悸惠惓悴忰悽惆悵惘慍愕愆惶惷愀惴惺愃愡惻惱愍愎慇愾愨愧慊愿愼愬愴愽慂慄慳慷慘慙慚慫慴慯慥慱慟慝慓慵憙憖憇憬憔憚憊憑憫憮懌懊應懷懈懃懆憺懋罹懍懦懣懶懺懴懿懽懼懾戀戈戉戍戌戔戛戞戡截戮戰戲戳扁扎扞扣扛扠扨扼抂抉找抒抓抖拔抃抔拗拑抻拏拿拆擔拈拜拌拊拂拇抛拉挌拮拱挧挂挈拯拵捐挾捍搜捏掖掎掀掫捶掣掏掉掟掵捫捩掾揩揀揆揣揉插揶揄搖搴搆搓搦搶攝搗搨搏摧摯摶摎攪撕撓撥撩撈撼據擒擅擇撻擘擂擱擧舉擠擡抬擣擯攬擶擴擲擺攀擽攘攜攅攤攣攫攴攵攷收攸畋效敖敕敍敘敞敝敲數斂斃變斛斟斫斷旃旆旁旄旌旒旛旙无旡旱杲昊昃旻杳昵昶昴昜晏晄晉晁晞晝晤晧晨晟晢晰暃暈暎暉暄暘暝曁暹曉暾暼曄暸曖曚曠昿曦曩曰曵曷朏朖朞朦朧霸朮朿朶杁朸朷杆杞杠杙杣杤枉杰枩杼杪枌枋枦枡枅枷柯枴柬枳柩枸柤柞柝柢柮枹柎柆柧檜栞框栩桀桍栲桎梳栫桙档桷桿梟梏梭梔條梛梃檮梹桴梵梠梺椏梍桾椁棊椈棘椢椦棡椌棍棔棧棕椶椒椄棗棣椥棹棠棯椨椪椚椣椡棆楹楷楜楸楫楔楾楮椹楴椽楙椰楡楞楝榁楪榲榮槐榿槁槓榾槎寨槊槝榻槃榧樮榑榠榜榕榴槞槨樂樛槿權槹槲槧樅榱樞槭樔槫樊樒櫁樣樓橄樌橲樶橸橇橢橙橦橈樸樢檐檍檠檄檢檣檗蘗檻櫃櫂檸檳檬櫞櫑櫟檪櫚櫪櫻欅蘖櫺欒欖鬱欟欸欷盜欹飮歇歃歉歐歙歔歛歟歡歸歹歿殀殄殃殍殘殕殞殤殪殫殯殲殱殳殷殼毆毋毓毟毬毫毳毯麾氈氓气氛氤氣汞汕汢汪沂沍沚沁沛汾汨汳沒沐泄泱泓沽泗泅泝沮沱沾沺泛泯泙泪洟衍洶洫洽洸洙洵洳洒洌浣涓浤浚浹浙涎涕濤涅淹渕渊涵淇淦涸淆淬淞淌淨淒淅淺淙淤淕淪淮渭湮渮渙湲湟渾渣湫渫湶湍渟湃渺湎渤滿渝游溂溪溘滉溷滓溽溯滄溲滔滕溏溥滂溟潁漑灌滬滸滾漿滲漱滯漲滌漾漓滷澆潺潸澁澀潯潛濳潭澂潼潘澎澑濂潦澳澣澡澤澹濆澪濟濕濬濔濘濱濮濛瀉瀋濺瀑瀁瀏濾瀛瀚潴瀝瀘瀟瀰瀾瀲灑灣炙炒炯烱炬炸炳炮烟烋烝烙焉烽焜焙煥煕熈煦煢煌煖煬熏燻熄熕熨熬燗熹熾燒燉燔燎燠燬燧燵燼燹燿爍爐爛爨爭爬爰爲爻爼爿牀牆牋牘牴牾犂犁犇犒犖犢犧犹犲狃狆狄狎狒狢狠狡狹狷倏猗猊猜猖猝猴猯猩猥猾獎獏默獗獪獨獰獸獵獻獺珈玳珎玻珀珥珮珞璢琅瑯琥珸琲琺瑕琿瑟瑙瑁瑜瑩瑰瑣瑪瑶瑾璋璞璧瓊瓏瓔珱瓠瓣瓧瓩瓮瓲瓰瓱瓸瓷甄甃甅甌甎甍甕甓甞甦甬甼畄畍畊畉畛畆畚畩畤畧畫畭畸當疆疇畴疊疉疂疔疚疝疥疣痂疳痃疵疽疸疼疱痍痊痒痙痣痞痾痿痼瘁痰痺痲痳瘋瘍瘉瘟瘧瘠瘡瘢瘤瘴瘰瘻癇癈癆癜癘癡癢癨癩癪癧癬癰癲癶癸發皀皃皈皋皎皖皓皙皚皰皴皸皹皺盂盍盖盒盞盡盥盧盪蘯盻眈眇眄眩眤眞眥眦眛眷眸睇睚睨睫睛睥睿睾睹瞎瞋瞑瞠瞞瞰瞶瞹瞿瞼瞽瞻矇矍矗矚矜矣矮矼砌砒礦砠礪硅碎硴碆硼碚碌碣碵碪碯磑磆磋磔碾碼磅磊磬磧磚磽磴礇礒礑礙礬礫祀祠祗祟祚祕祓祺祿禊禝禧齋禪禮禳禹禺秉秕秧秬秡秣稈稍稘稙稠稟禀稱稻稾稷穃穗穉穡穢穩龝穰穹穽窈窗窕窘窖窩竈窰窶竅竄窿邃竇竊竍竏竕竓站竚竝竡竢竦竭竰笂笏笊笆笳笘笙笞笵笨笶筐筺笄筍笋筌筅筵筥筴筧筰筱筬筮箝箘箟箍箜箚箋箒箏筝箙篋篁篌篏箴篆篝篩簑簔篦篥籠簀簇簓篳篷簗簍篶簣簧簪簟簷簫簽籌籃籔籏籀籐籘籟籤籖籥籬籵粃粐粤粭粢粫粡粨粳粲粱粮粹粽糀糅糂糘糒糜糢鬻糯糲糴糶糺紆紂紜紕紊絅絋紮紲紿紵絆絳絖絎絲絨絮絏絣經綉絛綏絽綛綺綮綣綵緇綽綫總綢綯緜綸綟綰緘緝緤緞緻緲緡縅縊縣縡縒縱縟縉縋縢繆繦縻縵縹繃縷縲縺繧繝繖繞繙繚繹繪繩繼繻纃緕繽辮繿纈纉續纒纐纓纔纖纎纛纜缸缺罅罌罍罎罐网罕罔罘罟罠罨罩罧罸羂羆羃羈羇羌羔羞羝羚羣羯羲羹羮羶羸譱翅翆翊翕翔翡翦翩翳翹飜耆耄耋耒耘耙耜耡耨耿耻聊聆聒聘聚聟聢聨聳聲聰聶聹聽聿肄肆肅肛肓肚肭冐肬胛胥胙胝胄胚胖脉胯胱脛脩脣脯腋隋腆脾腓腑胼腱腮腥腦腴膃膈膊膀膂膠膕膤膣腟膓膩膰膵膾膸膽臀臂膺臉臍臑臙臘臈臚臟臠臧臺臻臾舁舂舅與舊舍舐舖舩舫舸舳艀艙艘艝艚艟艤艢艨艪艫舮艱艷艸艾芍芒芫芟芻芬苡苣苟苒苴苳苺莓范苻苹苞茆苜茉苙茵茴茖茲茱荀茹荐荅茯茫茗茘莅莚莪莟莢莖茣莎莇莊荼莵荳荵莠莉莨菴萓菫菎菽萃菘萋菁菷萇菠菲萍萢萠莽萸蔆菻葭萪萼蕚蒄葷葫蒭葮蒂葩葆萬葯葹萵蓊葢蒹蒿蒟蓙蓍蒻蓚蓐蓁蓆蓖蒡蔡蓿蓴蔗蔘蔬蔟蔕蔔蓼蕀蕣蕘蕈蕁蘂蕋蕕薀薤薈薑薊薨蕭薔薛藪薇薜蕷蕾薐藉薺藏薹藐藕藝藥藜藹蘊蘓蘋藾藺蘆蘢蘚蘰蘿虍乕虔號虧虱蚓蚣蚩蚪蚋蚌蚶蚯蛄蛆蚰蛉蠣蚫蛔蛞蛩蛬蛟蛛蛯蜒蜆蜈蜀蜃蛻蜑蜉蜍蛹蜊蜴蜿蜷蜻蜥蜩蜚蝠蝟蝸蝌蝎蝴蝗蝨蝮蝙蝓蝣蝪蠅螢螟螂螯蟋螽蟀蟐雖螫蟄螳蟇蟆螻蟯蟲蟠蠏蠍蟾蟶蟷蠎蟒蠑蠖蠕蠢蠡蠱蠶蠹蠧蠻衄衂衒衙衞衢衫袁衾袞衵衽袵衲袂袗袒袮袙袢袍袤袰袿袱裃裄裔裘裙裝裹褂裼裴裨裲褄褌褊褓襃褞褥褪褫襁襄褻褶褸襌褝襠襞襦襤襭襪襯襴襷襾覃覈覊覓覘覡覩覦覬覯覲覺覽覿觀觚觜觝觧觴觸訃訖訐訌訛訝訥訶詁詛詒詆詈詼詭詬詢誅誂誄誨誡誑誥誦誚誣諄諍諂諚諫諳諧諤諱謔諠諢諷諞諛謌謇謚諡謖謐謗謠謳鞫謦謫謾謨譁譌譏譎證譖譛譚譫譟譬譯譴譽讀讌讎讒讓讖讙讚谺豁谿豈豌豎豐豕豢豬豸豺貂貉貅貊貍貎貔豼貘戝貭貪貽貲貳貮貶賈賁賤賣賚賽賺賻贄贅贊贇贏贍贐齎贓賍贔贖赧赭赱赳趁趙跂趾趺跏跚跖跌跛跋跪跫跟跣跼踈踉跿踝踞踐踟蹂踵踰踴蹊蹇蹉蹌蹐蹈蹙蹤蹠踪蹣蹕蹶蹲蹼躁躇躅躄躋躊躓躑躔躙躪躡躬躰軆躱躾軅軈軋軛軣軼軻軫軾輊輅輕輒輙輓輜輟輛輌輦輳輻輹轅轂輾轌轉轆轎轗轜轢轣轤辜辟辣辭辯辷迚迥迢迪迯邇迴逅迹迺逑逕逡逍逞逖逋逧逶逵逹迸遏遐遑遒逎遉逾遖遘遞遨遯遶隨遲邂遽邁邀邊邉邏邨邯邱邵郢郤扈郛鄂鄒鄙鄲鄰酊酖酘酣酥酩酳酲醋醉醂醢醫醯醪醵醴醺釀釁釉釋釐釖釟釡釛釼釵釶鈞釿鈔鈬鈕鈑鉞鉗鉅鉉鉤鉈銕鈿鉋鉐銜銖銓銛鉚鋏銹銷鋩錏鋺鍄錮錙錢錚錣錺錵錻鍜鍠鍼鍮鍖鎰鎬鎭鎔鎹鏖鏗鏨鏥鏘鏃鏝鏐鏈鏤鐚鐔鐓鐃鐇鐐鐶鐫鐵鐡鐺鑁鑒鑄鑛鑠鑢鑞鑪鈩鑰鑵鑷鑽鑚鑼鑾钁鑿閂閇閊閔閖閘閙閠閨閧閭閼閻閹閾闊濶闃闍闌闕闔闖關闡闥闢阡阨阮阯陂陌陏陋陷陜陞陝陟陦陲陬隍隘隕隗險隧隱隲隰隴隶隸隹雎雋雉雍襍雜霍雕雹霄霆霈霓霎霑霏霖霙霤霪霰霹霽霾靄靆靈靂靉靜靠靤靦靨勒靫靱靹鞅靼鞁靺鞆鞋鞏鞐鞜鞨鞦鞣鞳鞴韃韆韈韋韜韭齏韲竟韶韵頏頌頸頤頡頷頽顆顏顋顫顯顰顱顴顳颪颯颱颶飄飃飆飩飫餃餉餒餔餘餡餝餞餤餠餬餮餽餾饂饉饅饐饋饑饒饌饕馗馘馥馭馮馼駟駛駝駘駑駭駮駱駲駻駸騁騏騅駢騙騫騷驅驂驀驃騾驕驍驛驗驟驢驥驤驩驫驪骭骰骼髀髏髑髓體髞髟髢髣髦髯髫髮髴髱髷髻鬆鬘鬚鬟鬢鬣鬥鬧鬨鬩鬪鬮鬯鬲魄魃魏魍魎魑魘魴鮓鮃鮑鮖鮗鮟鮠鮨鮴鯀鯊鮹鯆鯏鯑鯒鯣鯢鯤鯔鯡鰺鯲鯱鯰鰕鰔鰉鰓鰌鰆鰈鰒鰊鰄鰮鰛鰥鰤鰡鰰鱇鰲鱆鰾鱚鱠鱧鱶鱸鳧鳬鳰鴉鴈鳫鴃鴆鴪鴦鶯鴣鴟鵄鴕鴒鵁鴿鴾鵆鵈鵝鵞鵤鵑鵐鵙鵲鶉鶇鶫鵯鵺鶚鶤鶩鶲鷄鷁鶻鶸鶺鷆鷏鷂鷙鷓鷸鷦鷭鷯鷽鸚鸛鸞鹵鹹鹽麁麈麋麌麒麕麑麝麥麩麸麪麭靡黌黎黏黐黔黜點黝黠黥黨黯黴黶黷黹黻黼黽鼇鼈皷鼕鼡鼬鼾齊齒齔齣齟齠齡齦齧齬齪齷齲齶龕龜龠堯槇遙瑤凜熙", "jisSym": "　、。，．・：；？！゛゜´｀¨＾￣＿ヽヾゝゞ〃仝々〆〇ー―‐／＼〜‖｜…‥‘’“”（）〔〕［］｛｝〈〉《》「」『』【】＋−±×÷＝≠＜＞≦≧∞∴♂♀°′″℃￥＄¢£％＃＆＊＠§☆★○●◎◇◆□■△▲▽▼※〒→←↑↓〓∈∋⊆⊇⊂⊃∪∩∧∨¬⇒⇔∀∃∠⊥⌒∂∇≡≒≪≫√∽∝∵∫∬Å‰♯♭♪†‡¶◯"};})();

/* ============================================================
 * ===== ファイル: store.js (元 fontstudio-store.js) =====
 * ============================================================ */
;/* Font Studio — store.js : プロジェクトのデータ形式と IndexedDB 保存 */
(function () {
  'use strict';
  var FS = window.FS = window.FS || {};
  var DB_NAME = 'fontstudio-v1', ST = 'projects';
  var dbp = null;

  function openDB() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      if (!window.indexedDB) { rej(new Error('このブラウザではIndexedDBが使えません')); return; }
      var r;
      try { r = indexedDB.open(DB_NAME, 1); } catch (e) { rej(e); return; }
      r.onupgradeneeded = function () {
        var db = r.result;
        if (!db.objectStoreNames.contains(ST)) db.createObjectStore(ST, { keyPath: 'id' });
      };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error || new Error('保存領域を開けませんでした')); };
      r.onblocked = function () { rej(new Error('保存領域が別のタブで使用中です')); };
    });
    dbp.catch(function () { dbp = null; });
    return dbp;
  }

  function run(mode, fn) {
    return openDB().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction(ST, mode), out;
        try { out = fn(t.objectStore(ST)); } catch (e) { rej(e); return; }
        t.oncomplete = function () { res(out ? out.result : undefined); };
        t.onerror = function () { rej(t.error || new Error('保存に失敗しました')); };
        t.onabort = function () { rej(t.error || new Error('保存が中断されました（容量不足の可能性）')); };
      });
    });
  }

  function uid() {
    return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function clone(o) {
    return (typeof structuredClone === 'function') ? structuredClone(o) : JSON.parse(JSON.stringify(o));
  }
  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }

  /* ---- グリフの標準値 ---- */
  function isWide(cp) {
    return (cp >= 0x3000 && cp <= 0x30FF) || (cp >= 0x3400 && cp <= 0x9FFF) ||
      (cp >= 0xF900 && cp <= 0xFAFF) || (cp >= 0xFF00 && cp <= 0xFF60) || cp >= 0x20000;
  }
  function makeGlyph(cp, m) {
    var upm = m.upm;
    var adv = cp === 0x20 ? Math.round(upm * 0.3) : (isWide(cp) ? upm : Math.round(upm * 0.6));
    var side = Math.round(upm * 0.05);
    return {
      cp: cp,
      advance: adv,               // 文字幅
      height: m.ascender - m.descender, // 高さ
      lsb: side, rsb: side,       // 左右サイドベアリング
      baseline: 0,                // ベースラインのずれ
      status: 'empty',            // empty | wip | done
      mode: null,                 // null | pixel | vector | image（編集方式）
      data: null,                 // 描画データ（方式ごと）
      outline: [],                // 出力用の共通輪郭
      origin: null                // 既存フォント取り込み時の元データ（将来用）
    };
  }

  /* ---- 追加するグリフのキャンバス（プロジェクトごとの設定） ----
     ng = { h, w（null=自動: 全角は高さと同じ、半角は半分）, base（null=自動）, unit（null=自動） } */
  function cleanGrid(ng) {
    if (!ng || typeof ng !== 'object') return null;
    function int(v, lo, hi) { if (v === null || v === undefined || v === '') return null; v = Math.round(Number(v)); return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : null; }
    var h = int(ng.h, 1, 128); if (h === null) return null;
    return { h: h, w: int(ng.w, 1, 128), base: int(ng.base, 0, h), unit: int(ng.unit, 1, 2000) };
  }
  function gridFor(cp, m, ng) {
    var unit = ng.unit || Math.max(1, Math.round((m.ascender - m.descender) / ng.h));
    var base = ng.base !== null ? ng.base : Math.max(0, Math.min(ng.h, Math.round(m.ascender / unit)));
    var w = ng.w || (isWide(cp) ? ng.h : Math.max(1, Math.ceil(ng.h / 2)));
    return { w: w, h: ng.h, base: base, unit: unit };
  }
  /* まだ何も描いていないグリフに、キャンバスの形を持たせる */
  function applyNewGrid(g, m, ng) {
    if (!ng || g.mode) return false;
    g.grid = gridFor(g.cp, m, ng);
    g.advance = g.grid.w * g.grid.unit;
    return true;
  }

  function newProject(name, author) {
    var now = Date.now();
    return {
      format: 'fontstudio-project', schema: 1, id: uid(),
      name: name || '名称未設定', author: author || '', version: '1.000',
      copyright: '', license: '',
      created: now, updated: now,
      metrics: { upm: 1000, ascender: 800, descender: -200, lineGap: 0, xHeight: 500, capHeight: 700 },
      settings: { autosave: true },
      metricsExt: { auto: true, useTypo: true },
      glyphs: {}, kerning: [], ligatures: [], substitutions: [],
      custom: {}                  // 独自グリフの名前・メモ・割り当て状態（キー=グリフのキー）。custom-glyphs.js 参照
    };
  }

  /* 読み込んだデータを検証して標準形にそろえる */
  function normalize(p) {
    if (!p || typeof p !== 'object' || typeof p.glyphs !== 'object' || p.glyphs === null)
      throw new Error('Font Studioのプロジェクトではありません');
    var base = newProject();
    var q = {
      format: 'fontstudio-project', schema: 1,
      id: typeof p.id === 'string' && p.id ? p.id : uid(),
      name: String(p.name || '名称未設定').slice(0, 120),
      author: String(p.author || ''), version: String(p.version || '1.000'),
      copyright: String(p.copyright || ''), license: String(p.license || ''),
      created: num(p.created, Date.now()), updated: num(p.updated, Date.now()),
      metrics: {}, settings: { autosave: !(p.settings && p.settings.autosave === false), newGrid: cleanGrid(p.settings && p.settings.newGrid) },
      metricsExt: { auto: true, useTypo: true },
      glyphs: {},
      kerning: [], ligatures: [], substitutions: [], custom: {}
    };
    if (p.settings && p.settings.preview && typeof p.settings.preview === 'object') q.settings.preview = p.settings.preview;
    if (p.settings && Array.isArray(p.settings.palette)) q.settings.palette = p.settings.palette.filter(function (c) { return typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c); }).slice(0, 32);
    if (p.settings && p.settings.export && typeof p.settings.export === 'object' && !Array.isArray(p.settings.export)) q.settings.export = p.settings.export;
    if (p.sourceFont && typeof p.sourceFont === 'object' && typeof p.sourceFont.b64 === 'string') q.sourceFont = { name: String(p.sourceFont.name || ''), family: String(p.sourceFont.family || ''), size: num(p.sourceFont.size, 0), b64: p.sourceFont.b64 };
    if (q.sourceFont && num(p.sourceFont.dot, 0) >= 1) { var po = p.sourceFont.dotOff || {}; q.sourceFont.dot = num(p.sourceFont.dot, 0); q.sourceFont.dotOff = { x: num(po.x, 0), y: num(po.y, 0), auto: !!po.auto }; }
    var me = p.metricsExt;
    if (me && typeof me === 'object') {
      q.metricsExt.auto = me.auto !== false; q.metricsExt.useTypo = me.useTypo !== false;
      ['hheaAscent', 'hheaDescent', 'hheaLineGap', 'typoAscent', 'typoDescent', 'typoLineGap', 'winAscent', 'winDescent'].forEach(function (k) { if (isFinite(Number(me[k])) && me[k] !== null && me[k] !== '') q.metricsExt[k] = Number(me[k]); });
    }
    function okCp(v) { return typeof v === 'number' && isFinite(v) && v >= 0 && v <= 0x10FFFF && v === Math.floor(v); }
    if (Array.isArray(p.kerning)) p.kerning.forEach(function (k) {
      if (k && okCp(k.left) && okCp(k.right) && isFinite(Number(k.value)) && Math.round(Number(k.value)) !== 0) q.kerning.push({ left: k.left, right: k.right, value: Math.round(Number(k.value)) });
    });
    if (Array.isArray(p.ligatures)) p.ligatures.forEach(function (l) {
      if (l && Array.isArray(l.seq) && l.seq.length >= 2 && l.seq.every(okCp) && okCp(l.glyph)) q.ligatures.push({ seq: l.seq.slice(), glyph: l.glyph });
    });
    if (Array.isArray(p.substitutions)) p.substitutions.forEach(function (r) {
      if (r && okCp(r.from) && okCp(r.to)) q.substitutions.push({ from: r.from, to: r.to, feature: typeof r.feature === 'string' && r.feature ? r.feature.slice(0, 4) : 'calt' });
    });
    var pm = p.metrics || {};
    Object.keys(base.metrics).forEach(function (k) { q.metrics[k] = num(pm[k], base.metrics[k]); });
    Object.keys(p.glyphs).forEach(function (k) {
      var g = p.glyphs[k], cp = parseInt(k, 10);
      if (!g || !isFinite(cp) || cp < 0 || cp > 0x10FFFF) return;
      var d = makeGlyph(cp, q.metrics);
      d.advance = num(g.advance, d.advance); d.height = num(g.height, d.height);
      d.lsb = num(g.lsb, d.lsb); d.rsb = num(g.rsb, d.rsb); d.baseline = num(g.baseline, 0);
      d.status = (g.status === 'wip' || g.status === 'done') ? g.status : 'empty';
      d.mode = (g.mode === 'pixel' || g.mode === 'vector' || g.mode === 'image') ? g.mode : null;
      d.data = g.data === undefined ? null : g.data;
      d.outline = Array.isArray(g.outline) ? g.outline : [];
      d.origin = g.origin === undefined ? null : g.origin;
      var gr = g.grid;
      if (gr && num(gr.w, 0) >= 1 && num(gr.h, 0) >= 1 && num(gr.unit, 0) >= 1) d.grid = { w: Math.min(128, Math.round(gr.w)), h: Math.min(128, Math.round(gr.h)), base: Math.max(0, Math.min(Math.round(gr.h), Math.round(num(gr.base, 0)))), unit: num(gr.unit, 1) };
      q.glyphs[cp] = d;
    });
    /* 独自グリフの登録情報（名前・メモ・未割り当てフラグ）。グリフ本体がないものは捨てる。古いデータ（custom なし）はそのまま空で読める */
    if (p.custom && typeof p.custom === 'object' && !Array.isArray(p.custom)) {
      Object.keys(p.custom).forEach(function (k) {
        var cp = parseInt(k, 10), c = p.custom[k];
        if (!isFinite(cp) || !q.glyphs[cp] || !c || typeof c !== 'object') return;
        q.custom[cp] = { name: String(c.name || '').slice(0, 60), note: String(c.note || '').slice(0, 300), un: c.un === true, ps: /^[A-Za-z][A-Za-z0-9._]{0,39}$/.test(String(c.ps || '')) ? String(c.ps) : '',
          created: num(c.created, q.created), updated: num(c.updated, q.updated) };
      });
    }
    return q;
  }

  function summary(p) {
    return { id: p.id, name: p.name, author: p.author, updated: p.updated, created: p.created,
      count: Object.keys(p.glyphs).length };
  }

  /* 書き出し用のhhea・OS/2メトリクス。ext=null のときは自動値。extents={ymax,ymin} は字形の範囲 */
  function extMetrics(p, extents) {
    var m = p.metrics, me = p.metricsExt || { auto: true }, a = {
      hheaAscent: m.ascender, hheaDescent: m.descender, hheaLineGap: m.lineGap,
      typoAscent: m.ascender, typoDescent: m.descender, typoLineGap: m.lineGap,
      winAscent: Math.max(m.ascender, extents ? Math.ceil(extents.ymax) : 0), winDescent: Math.max(-m.descender, extents ? Math.ceil(-extents.ymin) : 0)
    };
    if (!me.auto) Object.keys(a).forEach(function (k) { if (me[k] !== undefined) a[k] = me[k]; });
    return a;
  }

  FS.store = {
    extMetrics: extMetrics,
    available: function () { return openDB().then(function () { return true; }); },
    newProject: newProject, normalize: normalize, makeGlyph: makeGlyph, clone: clone, cleanGrid: cleanGrid, gridFor: gridFor, applyNewGrid: applyNewGrid,
    put: function (p) { return run('readwrite', function (s) { return s.put(p); }); },
    get: function (id) {
      return run('readonly', function (s) { return s.get(id); }).then(function (p) {
        return p ? normalize(p) : null;
      });
    },
    remove: function (id) { return run('readwrite', function (s) { return s.delete(id); }); },
    list: function () {
      return run('readonly', function (s) { return s.getAll(); }).then(function (a) {
        return (a || []).map(function (p) { return summary(p); })
          .sort(function (x, y) { return y.updated - x.updated; });
      });
    },
    duplicate: function (id) {
      return FS.store.get(id).then(function (p) {
        if (!p) throw new Error('プロジェクトが見つかりません');
        var c = clone(p); c.id = uid(); c.name = p.name + ' のコピー';
        c.created = c.updated = Date.now();
        return FS.store.put(c).then(function () { return c; });
      });
    },
    allProjects: function () {
      return run('readonly', function (s) { return s.getAll(); }).then(function (a) {
        return (a || []).map(normalize);
      });
    },
    /* JSONバックアップ（1件 / 全件） */
    toJSON: function (p) { return JSON.stringify(p); },
    backupJSON: function (list) {
      return JSON.stringify({ format: 'fontstudio-backup', schema: 1, exported: Date.now(), projects: list });
    },
    /* JSONから新しいプロジェクトとして取り込む（既存を上書きしない） */
    parseImport: function (text) {
      var o;
      try { o = JSON.parse(text); } catch (e) { throw new Error('JSONとして読み込めませんでした'); }
      var arr = (o && o.format === 'fontstudio-backup' && Array.isArray(o.projects)) ? o.projects : [o];
      if (!arr.length) throw new Error('プロジェクトが含まれていません');
      return arr.map(function (x) {
        var q = normalize(x); q.id = uid(); q.updated = Date.now(); return q;
      });
    }
  };
})();

/* ============================================================
 * ===== ファイル: glyphs.js (元 fontstudio-glyphs.js) =====
 * ============================================================ */
;/* Font Studio — glyphs.js : 文字カテゴリー・仮想スクロールのグリフ一覧 */
(function () {
  'use strict';
  var FS = window.FS = window.FS || {};
  var CH = FS.CHARS || { kanji1: '', kanji2: '', jisSym: '' };

  function range(a, b) { var r = []; for (var i = a; i <= b; i++) r.push(i); return r; }
  function fromStr(s) { return Array.from(s, function (c) { return c.codePointAt(0); }); }

  var defs = [
    { id: 'upper', name: '英大文字', cps: range(65, 90) },
    { id: 'lower', name: '英小文字', cps: range(97, 122) },
    { id: 'digit', name: '数字', cps: range(48, 57) },
    { id: 'symbol', name: '記号（半角）', cps: [0x20].concat(range(33, 47), range(58, 64), range(91, 96), range(123, 126)) },
    { id: 'hira', name: 'ひらがな', cps: range(0x3041, 0x3096).concat([0x309D, 0x309E]) },
    { id: 'kata', name: 'カタカナ', cps: range(0x30A1, 0x30FA).concat(range(0x30FC, 0x30FE)) },
    { id: 'jsym', name: '記号（全角）', cps: fromStr(CH.jisSym) },
    { id: 'fwide', name: '全角英数', cps: range(0xFF10, 0xFF19).concat(range(0xFF21, 0xFF3A), range(0xFF41, 0xFF5A)) },
    { id: 'latinx', name: 'ラテン拡張', cps: range(0xA1, 0xAC).concat(range(0xAE, 0x17F)) },
    { id: 'emoji', name: '絵文字', cps: range(0x1F600, 0x1F64F).concat(range(0x1F910, 0x1F92F), range(0x1F300, 0x1F320), range(0x1F330, 0x1F37C), range(0x1F380, 0x1F393), range(0x1F3A0, 0x1F3C4), range(0x1F400, 0x1F43E), [0x1F440], range(0x1F442, 0x1F4FC), range(0x1F680, 0x1F6C5), [0x2600, 0x2601, 0x2614, 0x2615, 0x2728, 0x2764, 0x2B50, 0x2705, 0x274C, 0x26A1, 0x2B06, 0x2B07, 0x27A1, 0x2B05]) },
    { id: 'kanji1', name: '漢字（JIS第1水準）', cps: fromStr(CH.kanji1) },
    { id: 'kanji2', name: '漢字（JIS第2水準）', cps: fromStr(CH.kanji2) }
  ];

  var catOf = new Map();
  defs.forEach(function (c) {
    c.cps = c.cps.filter(function (cp) {
      if (catOf.has(cp)) return false;
      catOf.set(cp, c.id); return true;
    });
  });

  FS.Cats = {
    list: defs,
    byId: function (id) { for (var i = 0; i < defs.length; i++) if (defs[i].id === id) return defs[i]; return null; },
    of: function (cp) { return catOf.get(cp) || 'other'; }
  };

  /* 登録できるコードポイントか */
  FS.validCp = function (cp) {
    if (!isFinite(cp) || cp < 0x20 || cp > 0x10FFFF) return false;
    if (cp >= 0x7F && cp <= 0x9F) return false;
    if (cp >= 0xD800 && cp <= 0xDFFF) return false;
    if (cp >= 0xFDD0 && cp <= 0xFDEF) return false;
    if ((cp & 0xFFFE) === 0xFFFE) return false;
    return true;
  };
  FS.hex = function (cp) { var h = cp.toString(16).toUpperCase(); while (h.length < 4) h = '0' + h; return h; };
  FS.esc = function (s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  /* ---- 仮想スクロールのグリッド ---- */
  function VGrid(scroller, cellHTML) {
    this.sc = scroller;
    this.layer = scroller.querySelector('.vlayer');
    this.spacer = scroller.querySelector('.vspacer');
    this.cellHTML = cellHTML;
    this.items = [];
    this.cw = 68; this.ch = 80; this.pad = 8;
    this.sig = ''; this.raf = 0;
    var self = this;
    scroller.addEventListener('scroll', function () { self.schedule(); }, { passive: true });
    if (window.ResizeObserver) new ResizeObserver(function () { self.schedule(); }).observe(scroller);
    else window.addEventListener('resize', function () { self.schedule(); });
  }
  VGrid.prototype.cols = function () {
    return Math.max(1, Math.floor((this.sc.clientWidth - this.pad * 2) / this.cw));
  };
  VGrid.prototype.setItems = function (items, keepScroll) {
    this.items = items; this.sig = '';
    if (!keepScroll) this.sc.scrollTop = 0;
    this.render();
  };
  VGrid.prototype.schedule = function () {
    if (this.raf) return;
    var self = this;
    this.raf = requestAnimationFrame(function () { self.raf = 0; self.render(); });
  };
  VGrid.prototype.invalidate = function () { this.sig = ''; this.schedule(); };
  VGrid.prototype.render = function () {
    var n = this.items.length, cols = this.cols();
    var rows = Math.ceil(n / cols);
    var vh = this.sc.clientHeight || 400;
    var first = Math.max(0, Math.floor((this.sc.scrollTop - this.pad) / this.ch) - 2);
    var last = Math.min(rows - 1, Math.ceil((this.sc.scrollTop + vh) / this.ch) + 2);
    var sig = [first, last, cols, n].join(',');
    if (sig === this.sig) return;
    this.sig = sig;
    this.spacer.style.height = (rows * this.ch + this.pad * 2) + 'px';
    var html = [];
    for (var r = first; r <= last; r++) {
      for (var c = 0; c < cols; c++) {
        var i = r * cols + c;
        if (i >= n) break;
        html.push(this.cellHTML(this.items[i], this.pad + c * this.cw, this.pad + r * this.ch));
      }
    }
    this.layer.innerHTML = html.join('');
  };
  VGrid.prototype.scrollToIndex = function (i) {
    var cols = this.cols(), row = Math.floor(i / cols);
    var top = this.pad + row * this.ch, bot = top + this.ch;
    if (top < this.sc.scrollTop) this.sc.scrollTop = Math.max(0, top - this.pad);
    else if (bot > this.sc.scrollTop + this.sc.clientHeight)
      this.sc.scrollTop = bot - this.sc.clientHeight + this.pad;
    this.schedule();
  };
  FS.VGrid = VGrid;
})();

/* ============================================================
 * ===== ファイル: pixel-editor.js (元 fontstudio-pixel-editor.js) =====
 * ============================================================ */
;/* Font Studio — pixel-editor.js : Phase 2 ピクセルエディター／輪郭生成／サムネイル */
(function () {
  'use strict';
  var FS = window.FS = window.FS || {};
  var esc = FS.esc, hex = FS.hex;
  var A = null; // FS.app（app.jsが渡す）

  /* ================= 共通：ピクセル→輪郭 ================= */
  /* data = {w,h,base,unit,rows:['0101',...]} → [{closed:true,nodes:[{x,y}]}]
     座標はフォント単位（Y上向き）。外側の輪郭は時計回り（TrueType方式）、穴は反時計回り。
     OpenType(CFF)へ出力するときは向きを反転する。
     ノードは {x,y} のほか、ベジェ用に {ix,iy}（手前のハンドル）{ox,oy}（先のハンドル）を持てる。 */
  function pixelOutline(d) {
    var w = d.w, h = d.h, u = d.unit, b = d.base, list = [], edges = new Map();
    function add(x1, y1, x2, y2) {
      var rk = x2 + ',' + y2 + ',' + x1 + ',' + y1;
      if (edges.has(rk)) { edges.delete(rk); return; }
      edges.set(x1 + ',' + y1 + ',' + x2 + ',' + y2, [x1, y1, x2, y2, false]);
    }
    for (var y = 0; y < h; y++) {
      var row = d.rows[y];
      for (var x = 0; x < w; x++) {
        if (row.charCodeAt(x) === 49) {
          add(x, y, x + 1, y); add(x + 1, y, x + 1, y + 1);
          add(x + 1, y + 1, x, y + 1); add(x, y + 1, x, y);
        }
      }
    }
    var out = new Map();
    edges.forEach(function (e) {
      var k = e[0] + ',' + e[1]; var a = out.get(k);
      if (!a) { a = []; out.set(k, a); } a.push(e); list.push(e);
    });
    var contours = [];
    list.forEach(function (first) {
      if (first[4]) return;
      var pts = [], cur = first, sk = first[0] + ',' + first[1], guard = 0;
      for (;;) {
        cur[4] = true; pts.push([cur[0], cur[1]]);
        var nk = cur[2] + ',' + cur[3];
        if (nk === sk || ++guard > 1000000) break;
        var cands = out.get(nk), nxt = null;
        if (cands) for (var i = 0; i < cands.length; i++) if (!cands[i][4]) { nxt = cands[i]; break; }
        if (!nxt) break;
        cur = nxt;
      }
      // 一直線上の点を削除
      var n = pts.length, keep = [];
      for (var i = 0; i < n; i++) {
        var p = pts[(i + n - 1) % n], c = pts[i], q = pts[(i + 1) % n];
        if ((c[0] - p[0]) * (q[1] - c[1]) - (c[1] - p[1]) * (q[0] - c[0]) !== 0) keep.push(c);
      }
      if (keep.length >= 3) contours.push({
        closed: true,
        nodes: keep.map(function (p) { return { x: p[0] * u, y: (b - p[1]) * u }; })
      });
    });
    return contours;
  }

  function drawOutline(ctx, outline, ox, oy, sc) {
    ctx.beginPath();
    outline.forEach(function (c) {
      var N = c.nodes, n = N.length;
      if (!n) return;
      ctx.moveTo(ox + N[0].x * sc, oy - N[0].y * sc);
      var segs = c.closed ? n : n - 1;
      for (var i = 0; i < segs; i++) {
        var a = N[i], b = N[(i + 1) % n];
        if (a.ox != null || b.ix != null) {
          ctx.bezierCurveTo(
            ox + (a.ox != null ? a.ox : a.x) * sc, oy - (a.oy != null ? a.oy : a.y) * sc,
            ox + (b.ix != null ? b.ix : b.x) * sc, oy - (b.iy != null ? b.iy : b.y) * sc,
            ox + b.x * sc, oy - b.y * sc);
        } else if (!(c.closed && i === n - 1)) ctx.lineTo(ox + b.x * sc, oy - b.y * sc);
      }
      if (c.closed) ctx.closePath();
    });
    ctx.fill('nonzero');
  }

  /* グリフ一覧用サムネイル（黒で描いたPNG。ダークテーマはCSSで反転） */
  function thumbURL(g, m) {
    var S = 80, cv = document.createElement('canvas');
    cv.width = cv.height = S;
    var ctx = cv.getContext('2d');
    var em = (m.ascender - m.descender) || 1;
    var sc = Math.min(S / em, S / Math.max(g.advance, 1));
    var oy = (S - em * sc) / 2 + m.ascender * sc, ox = (S - g.advance * sc) / 2;
    ctx.fillStyle = '#000';
    drawOutline(ctx, g.outline, ox, oy, sc);
    return cv.toDataURL('image/png');
  }
  /* ---- グリッドの一括変更用（純粋な計算。元のデータは変更しない） ----
     o = { w, h, base, unit, ax }  未指定(null/undefined)は現状維持。ax = 'left' | 'center' | 'right'（横の位置）
     縦はベースラインを基準にそろえる（1つずつ変えるときの「グリッドサイズの変更」と同じ）。
     戻り値 { data, clipped }  clipped = はみ出して消えるドットの数 */
  function resizeData(d, o) {
    var w = o.w != null ? o.w : d.w, h = o.h != null ? o.h : d.h;
    var base = o.base != null ? o.base : d.base, unit = o.unit != null ? o.unit : d.unit;
    base = Math.max(0, Math.min(h, base));
    var oy = base - d.base;
    var ox = o.ax === 'center' ? Math.floor((w - d.w) / 2) : o.ax === 'right' ? (w - d.w) : 0;
    var rows = [], cols = d.cols ? [] : null, clipped = 0, y, x;
    for (y = 0; y < h; y++) {
      rows.push(new Array(w + 1).join('0'));
      if (cols) cols.push(new Array(w + 1).join('0'));
    }
    var rr = rows.map(function (r) { return r.split(''); }), cc = cols ? cols.map(function (r) { return r.split(''); }) : null;
    for (y = 0; y < d.h; y++) for (x = 0; x < d.w; x++) {
      if (d.rows[y].charCodeAt(x) !== 49) continue;
      var nx = x + ox, ny = y + oy;
      if (nx < 0 || nx >= w || ny < 0 || ny >= h) { clipped++; continue; }
      rr[ny][nx] = '1';
      if (cc) cc[ny][nx] = d.cols[y].charAt(x) || '0';
    }
    var nd = { w: w, h: h, base: base, unit: unit, rows: rr.map(function (r) { return r.join(''); }) };
    if (cc) { nd.cols = cc.map(function (r) { return r.join(''); }); nd.pal = (d.pal || []).slice(); }
    return { data: nd, clipped: clipped };
  }
  function isPixelGlyph(g) {
    return !!(g && g.mode === 'pixel' && g.data && Array.isArray(g.data.rows) && g.data.rows.length === g.data.h);
  }
  /* グリフ1字にグリッド変更を適用する（輪郭・左右の余白も作り直す）。fitAdvance=true で文字幅を「幅×1ピクセルの大きさ」にそろえる */
  function applyGrid(g, o) {
    if (!isPixelGlyph(g)) return null;
    var r = resizeData(g.data, o), d = r.data, minX = 1e9, maxX = -1, x, y;
    g.data = d; g.outline = pixelOutline(d);
    if (o.fitAdvance) g.advance = d.w * d.unit;
    for (y = 0; y < d.h; y++) for (x = 0; x < d.w; x++) if (d.rows[y].charCodeAt(x) === 49) { if (x < minX) minX = x; if (x > maxX) maxX = x; }
    if (maxX >= 0) { g.lsb = minX * d.unit; g.rsb = g.advance - (maxX + 1) * d.unit; }
    return r;
  }
  FS.pixel = { outline: pixelOutline, drawOutline: drawOutline, resizeData: resizeData, applyGrid: applyGrid, isPixelGlyph: isPixelGlyph };
  FS.thumbURL = thumbURL;

  /* ================= エディター本体 ================= */
  var TOOLS = [
    ['pen', 'ペン', 'B'], ['eraser', '消しゴム', 'E'], ['fill', '塗りつぶし', 'G'], ['line', '直線', 'L'],
    ['rect', '四角', 'R'], ['pick', 'スポイト', 'I'], ['select', '選択', 'M'], ['hand', 'スクロール', 'H']
  ];
  var E = {
    cp: null, w: 20, h: 20, base: 16, unit: 50, px: new Uint8Array(400), pal: [], curHex: null,
    zoom: 16, grid: true, ref: false, tool: 'pen', fillRect: false,
    undo: [], redo: [], sel: null, float: null, preview: null, drag: null, space: false, hover: null
  };
  var hist = new Map(), clip = null, clipPal = [], built = false, root, cv, ctx, sc, C = null, raf = 0, pvRaf = 0;
  var $ = function (s) { return root.querySelector(s); };

  function glyph() { var P = A.project(); return P && E.cp !== null ? P.glyphs[E.cp] : null; }
  function idx(x, y) { return y * E.w + x; }
  function inb(x, y) { return x >= 0 && y >= 0 && x < E.w && y < E.h; }
  function rowsOf() {
    var r = [];
    for (var y = 0; y < E.h; y++) {
      var s = '';
      for (var x = 0; x < E.w; x++) s += E.px[y * E.w + x] ? '1' : '0';
      r.push(s);
    }
    return r;
  }
  /* 値: 0=空, 1=単色で塗る, 2+i=パレットi番の色。色付きのときだけ cols（色番号の文字列）と pal を保存する */
  function dataOf() {
    var d = { w: E.w, h: E.h, base: E.base, unit: E.unit, rows: rowsOf() }, any = false, cols = [];
    for (var y = 0; y < E.h; y++) {
      var s = '';
      for (var x = 0; x < E.w; x++) { var v = E.px[y * E.w + x]; if (v > 1) { any = true; s += String.fromCharCode(48 + v - 1); } else s += '0'; }
      cols.push(s);
    }
    if (any) { d.cols = cols; d.pal = E.pal.slice(); }
    return d;
  }
  function brush() {
    if (!E.curHex) return 1;
    var i = E.pal.indexOf(E.curHex);
    if (i < 0) { if (E.pal.length >= 64) { A.toast('1つのグリフで使える色は64色までです', true); return 1; } E.pal.push(E.curHex); i = E.pal.length - 1; }
    return 2 + i;
  }
  function valColor(v, c) { return v > 1 && E.pal[v - 2] ? E.pal[v - 2] : c.ink; }

  /* ---- 読み込み・保存 ---- */
  function loadGlyph(cp) {
    var P = A.project(), g = P.glyphs[cp];
    E.cp = cp; E.sel = null; E.float = null; E.preview = null; E.drag = null;
    var d = g.data;
    if (g.mode === 'pixel' && d && d.rows && d.rows.length === d.h) {
      E.w = d.w; E.h = d.h; E.base = d.base; E.unit = d.unit; E.px = new Uint8Array(d.w * d.h);
      for (var y = 0; y < d.h; y++) for (var x = 0; x < d.w; x++) E.px[y * d.w + x] = d.rows[y].charCodeAt(x) === 49 ? 1 : 0;
      E.pal = [];
      if (d.cols && Array.isArray(d.pal) && d.cols.length === d.h) {
        E.pal = d.pal.slice(0, 64);
        for (y = 0; y < d.h; y++) for (x = 0; x < d.w; x++) if (E.px[y * d.w + x]) { var ci = d.cols[y].charCodeAt(x) - 48; if (ci >= 1 && ci <= E.pal.length) E.px[y * d.w + x] = 1 + ci; }
      }
    } else if (g.grid) {
      hist.delete(cp);
      E.w = g.grid.w; E.h = g.grid.h; E.base = g.grid.base; E.unit = g.grid.unit;
      E.px = new Uint8Array(E.w * E.h); E.pal = [];
    } else {
      hist.delete(cp);
      var u = Math.max(1, Math.round(P.metrics.upm / 20));
      E.unit = u; E.h = 20; E.base = Math.max(0, Math.min(20, Math.round(P.metrics.ascender / u)));
      E.w = Math.max(1, Math.min(128, Math.round(g.advance / u)));
      E.px = new Uint8Array(E.w * E.h); E.pal = [];
    }
    var h = hist.get(cp);
    if (!h) { h = { undo: [], redo: [] }; hist.set(cp, h); }
    E.undo = h.undo; E.redo = h.redo;
  }

  function sync() {
    var g = glyph(); if (!g) return;
    var d = dataOf(), minX = 1e9, maxX = -1, any = false;
    for (var y = 0; y < E.h; y++) for (var x = 0; x < E.w; x++) if (E.px[y * E.w + x]) {
      any = true; if (x < minX) minX = x; if (x > maxX) maxX = x;
    }
    g.mode = 'pixel'; g.data = d; g.outline = pixelOutline(d);
    if (any) {
      g.lsb = minX * E.unit; g.rsb = g.advance - (maxX + 1) * E.unit;
      if (g.status === 'empty') g.status = 'wip';
    }
    A.glyphChanged(E.cp); A.markDirty();
  }

  /* ---- 履歴 ---- */
  function snap() { return { w: E.w, h: E.h, base: E.base, unit: E.unit, px: E.px.slice(), pal: E.pal.slice() }; }
  function pushUndo() {
    E.undo.push(snap()); if (E.undo.length > 200) E.undo.shift();
    E.redo.length = 0; updateBtns();
  }
  function restore(s) {
    E.w = s.w; E.h = s.h; E.base = s.base; E.unit = s.unit; E.px = s.px.slice(); E.pal = (s.pal || []).slice();
    E.sel = null; E.float = null; layout();
  }
  function afterChange() { sync(); layout(); renderPanel(); updateBtns(); }
  function undo() {
    commitFloat(); if (!E.undo.length) return;
    E.redo.push(snap()); restore(E.undo.pop()); afterChange();
  }
  function redo() {
    commitFloat(); if (!E.redo.length) return;
    E.undo.push(snap()); restore(E.redo.pop()); afterChange();
  }

  /* ---- 選択・浮動 ---- */
  function normRect(a, b) {
    var x0 = Math.max(0, Math.min(a.x, b.x)), y0 = Math.max(0, Math.min(a.y, b.y));
    var x1 = Math.min(E.w - 1, Math.max(a.x, b.x)), y1 = Math.min(E.h - 1, Math.max(a.y, b.y));
    return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }
  function inSel(c) { var s = E.sel; return s && c.x >= s.x && c.y >= s.y && c.x < s.x + s.w && c.y < s.y + s.h; }
  function liftSel() {
    if (!E.sel || E.float) return;
    pushUndo();
    var s = E.sel, d = new Uint8Array(s.w * s.h);
    for (var y = 0; y < s.h; y++) for (var x = 0; x < s.w; x++) {
      d[y * s.w + x] = E.px[idx(s.x + x, s.y + y)]; E.px[idx(s.x + x, s.y + y)] = 0;
    }
    E.float = { w: s.w, h: s.h, data: d, x: s.x, y: s.y };
  }
  function commitFloat() {
    var f = E.float; if (!f) return;
    for (var y = 0; y < f.h; y++) for (var x = 0; x < f.w; x++) {
      if (f.data[y * f.w + x] && inb(f.x + x, f.y + y)) E.px[idx(f.x + x, f.y + y)] = f.data[y * f.w + x];
    }
    E.float = null; sync(); draw();
  }
  function copySel(cut) {
    var s = E.sel, d;
    clipPal = E.pal.slice();
    if (E.float) { d = E.float.data.slice(); clip = { w: E.float.w, h: E.float.h, data: d }; }
    else {
      if (!s) s = { x: 0, y: 0, w: E.w, h: E.h };
      d = new Uint8Array(s.w * s.h);
      for (var y = 0; y < s.h; y++) for (var x = 0; x < s.w; x++) d[y * s.w + x] = E.px[idx(s.x + x, s.y + y)];
      clip = { w: s.w, h: s.h, data: d };
    }
    A.toast(E.sel || E.float ? '選択範囲をコピーしました' : 'グリフ全体をコピーしました');
    if (cut) clearSel();
    updateBtns();
  }
  function clearSel() {
    if (E.float) { E.float = null; E.sel = null; sync(); draw(); return; }
    var s = E.sel; if (!s) return;
    pushUndo();
    for (var y = 0; y < s.h; y++) for (var x = 0; x < s.w; x++) E.px[idx(s.x + x, s.y + y)] = 0;
    afterChange();
  }
  function paste() {
    if (!clip) { A.toast('貼り付けるものがありません（先にコピーしてください）', true); return; }
    commitFloat(); pushUndo();
    var r = sc.getBoundingClientRect(), c = cv.getBoundingClientRect();
    var x = Math.max(0, Math.min(E.w - 1, Math.floor((r.left - c.left) / E.zoom)));
    var y = Math.max(0, Math.min(E.h - 1, Math.floor((r.top - c.top) / E.zoom)));
    var cd = clip.data.slice();
    for (var q = 0; q < cd.length; q++) if (cd[q] > 1) {
      var hx = clipPal[cd[q] - 2], pi = hx ? E.pal.indexOf(hx) : -1;
      if (hx && pi < 0 && E.pal.length < 64) { E.pal.push(hx); pi = E.pal.length - 1; }
      cd[q] = pi >= 0 ? 2 + pi : 1;
    }
    E.float = { w: clip.w, h: clip.h, data: cd, x: x, y: y };
    E.sel = { x: x, y: y, w: clip.w, h: clip.h };
    setTool('select'); draw(); updateBtns();
  }
  function flip(horiz) {
    var f = E.float, s = E.sel, w, h, get, set;
    if (f) { w = f.w; h = f.h; get = function (x, y) { return f.data[y * w + x]; }; set = function (x, y, v) { f.data[y * w + x] = v; }; }
    else {
      if (!s) s = { x: 0, y: 0, w: E.w, h: E.h };
      w = s.w; h = s.h;
      get = function (x, y) { return E.px[idx(s.x + x, s.y + y)]; };
      set = function (x, y, v) { E.px[idx(s.x + x, s.y + y)] = v; };
      pushUndo();
    }
    var tmp = new Uint8Array(w * h), x, y;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) tmp[y * w + x] = get(horiz ? w - 1 - x : x, horiz ? y : h - 1 - y);
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) set(x, y, tmp[y * w + x]);
    if (f) draw(); else afterChange();
  }
  function nudge(dx, dy, whole) {
    if (E.float) { E.float.x += dx; E.float.y += dy; E.sel.x += dx; E.sel.y += dy; draw(); return; }
    if (E.sel) { liftSel(); E.float.x += dx; E.float.y += dy; E.sel.x += dx; E.sel.y += dy; draw(); return; }
    if (!whole) return;
    pushUndo();
    var n = new Uint8Array(E.w * E.h);
    for (var y = 0; y < E.h; y++) for (var x = 0; x < E.w; x++)
      if (E.px[idx(x, y)] && inb(x + dx, y + dy)) n[idx(x + dx, y + dy)] = E.px[idx(x, y)];
    E.px = n; afterChange();
  }

  /* ---- 描画アルゴリズム ---- */
  function bres(x0, y0, x1, y1, fn) {
    var dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx + dy;
    for (;;) {
      fn(x0, y0);
      if (x0 === x1 && y0 === y1) break;
      var e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }
  function shapeCells(tool, a, b, filled) {
    var cells = [];
    if (tool === 'line') bres(a.x, a.y, b.x, b.y, function (x, y) { cells.push([x, y]); });
    else {
      var x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
      for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++)
        if (filled || x === x0 || x === x1 || y === y0 || y === y1) cells.push([x, y]);
    }
    return cells;
  }
  function floodFill(x, y, v) {
    if (!inb(x, y)) return false;
    var t = E.px[idx(x, y)]; if (t === v) return false;
    var st = [[x, y]];
    while (st.length) {
      var p = st.pop(), px = p[0], py = p[1];
      if (!inb(px, py) || E.px[idx(px, py)] !== t) continue;
      E.px[idx(px, py)] = v;
      st.push([px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]);
    }
    return true;
  }

  /* ---- グリッド変更 ---- */
  function resizeGrid(w, h, base, unit) {
    commitFloat(); pushUndo();
    var n = new Uint8Array(w * h), off = base - E.base;
    for (var y = 0; y < E.h; y++) for (var x = 0; x < E.w; x++) {
      var ny = y + off;
      if (E.px[idx(x, y)] && x < w && ny >= 0 && ny < h) n[ny * w + x] = E.px[idx(x, y)];
    }
    E.w = w; E.h = h; E.base = base; E.unit = unit; E.px = n; E.sel = null;
    afterChange(); fit();
  }
  function gridDialog() {
    commitFloat();
    A.dialog({
      title: 'グリッドサイズの変更', ok: '変更',
      body: '<label><span>幅（ピクセル数）</span><input type="text" name="w" value="' + E.w + '" inputmode="numeric"></label>' +
        '<label><span>高さ（ピクセル数）</span><input type="text" name="h" value="' + E.h + '" inputmode="numeric"></label>' +
        '<label><span>ベースラインの位置（上から何行目の下か）</span><input type="text" name="b" value="' + E.base + '" inputmode="numeric"></label>' +
        '<label><span>1ピクセルの大きさ（units）</span><input type="text" name="u" value="' + E.unit + '" inputmode="numeric"></label>' +
        '<p class="help">縮めると、はみ出した部分の絵は消えます（元に戻せます）。ベースラインを基準に絵の位置を保ちます。</p>',
      collect: function (f) {
        var w = +f.w.value, h = +f.h.value, b = +f.b.value, u = +f.u.value;
        function ok(v, a, z) { return isFinite(v) && v === Math.round(v) && v >= a && v <= z; }
        if (!ok(w, 1, 128) || !ok(h, 1, 128)) return { error: '幅と高さは1〜128の整数で指定してください' };
        if (!ok(b, 0, h)) return { error: 'ベースラインは0〜高さの整数で指定してください' };
        if (!ok(u, 1, 2000)) return { error: '1ピクセルの大きさは1〜2000で指定してください' };
        return { w: w, h: h, b: b, u: u };
      }
    }).then(function (v) { if (v) resizeGrid(v.w, v.h, v.b, v.u); });
  }

  /* ================= 描画（キャンバス） ================= */
  function colors() {
    if (C) return C;
    var cs = getComputedStyle(document.documentElement), g = function (n) { return cs.getPropertyValue(n).trim(); };
    C = { ink: g('--ink'), bg: g('--cell'), line: g('--line'), accent: g('--accent'), guide: g('--guide'), muted: g('--muted'), font: g('--font') };
    return C;
  }
  function layout() {
    var z = E.zoom, W = E.w * z, H = E.h * z, dpr = window.devicePixelRatio || 1;
    if (Math.max(W, H) * dpr > 8000) dpr = 1;
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv._dpr = dpr; draw();
  }
  function draw() {
    if (raf) return;
    raf = requestAnimationFrame(function () { raf = 0; paint(); });
  }
  function paint() {
    if (!built || A.view() !== 'editor') return;
    var c = colors(), z = E.zoom, W = E.w * z, H = E.h * z, dpr = cv._dpr || 1, x, y;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = c.bg; ctx.fillRect(0, 0, W, H);
    if (E.ref && E.cp !== null) {
      ctx.save(); ctx.globalAlpha = 0.2; ctx.fillStyle = c.ink;
      ctx.font = Math.round((A.project().metrics.upm / E.unit) * z) + 'px ' + c.font;
      ctx.textBaseline = 'alphabetic'; ctx.fillText(String.fromCodePoint(E.cp), 0, E.base * z); ctx.restore();
    }
    for (y = 0; y < E.h; y++) for (x = 0; x < E.w; x++) { var pv = E.px[y * E.w + x]; if (pv) { ctx.fillStyle = valColor(pv, c); ctx.fillRect(x * z, y * z, z, z); } }
    if (E.preview) {
      ctx.globalAlpha = 0.55; ctx.fillStyle = E.preview.val ? valColor(E.preview.val, c) : c.guide;
      E.preview.cells.forEach(function (p) { if (inb(p[0], p[1])) ctx.fillRect(p[0] * z, p[1] * z, z, z); });
      ctx.globalAlpha = 1;
    }
    if (E.float) {
      ctx.fillStyle = c.accent;
      var f = E.float;
      for (y = 0; y < f.h; y++) for (x = 0; x < f.w; x++) if (f.data[y * f.w + x] && inb(f.x + x, f.y + y)) ctx.fillRect((f.x + x) * z, (f.y + y) * z, z, z);
    }
    if (E.grid && z >= 6) {
      ctx.strokeStyle = c.line; ctx.lineWidth = 1; ctx.beginPath();
      for (x = 0; x <= E.w; x++) { ctx.moveTo(x * z + .5, 0); ctx.lineTo(x * z + .5, H); }
      for (y = 0; y <= E.h; y++) { ctx.moveTo(0, y * z + .5); ctx.lineTo(W, y * z + .5); }
      ctx.stroke();
    }
    // ガイド線
    var P = A.project(), m = P.metrics, g = glyph();
    function hline(row, col, dash) {
      var yy = Math.round(row * z) + .5;
      if (yy < 0 || yy > H) return;
      ctx.strokeStyle = col; ctx.setLineDash(dash || []); ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.lineWidth = 1.5;
    hline(E.base, c.guide);
    hline(E.base - m.ascender / E.unit, c.muted, [4, 4]);
    hline(E.base - m.descender / E.unit, c.muted, [4, 4]);
    hline(E.base - m.xHeight / E.unit, c.muted, [2, 4]);
    hline(E.base - m.capHeight / E.unit, c.muted, [2, 4]);
    if (g) {
      var ax = Math.round(g.advance / E.unit * z) + .5;
      ctx.strokeStyle = c.accent; ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.moveTo(ax, 0); ctx.lineTo(ax, H); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.lineWidth = 1;
    if (E.sel) {
      var s = E.sel;
      ctx.strokeStyle = c.accent; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
      ctx.strokeRect(s.x * z + 1, s.y * z + 1, s.w * z - 2, s.h * z - 2); ctx.setLineDash([]);
    }
    if (E.hover && !E.drag) {
      ctx.strokeStyle = c.accent; ctx.lineWidth = 1.5;
      ctx.strokeRect(E.hover.x * z + 1, E.hover.y * z + 1, z - 2, z - 2);
    }
    schedulePreview();
  }

  /* ================= ポインター操作 ================= */
  function cellAt(e) {
    var r = cv.getBoundingClientRect();
    return { x: Math.floor((e.clientX - r.left) / E.zoom), y: Math.floor((e.clientY - r.top) / E.zoom) };
  }
  function activeTool(e) { return (E.space || (e && e.button === 1)) ? 'hand' : E.tool; }

  function onDown(e) {
    if (E.cp === null) return;
    var tool = activeTool(e);
    if (tool === 'hand') {
      if (e.pointerType === 'touch') return; // タッチは標準スクロール
      E.drag = { pan: true, x: e.clientX, y: e.clientY, sl: sc.scrollLeft, st: sc.scrollTop };
      cv.setPointerCapture(e.pointerId); e.preventDefault(); return;
    }
    var c = cellAt(e), val = e.button === 2 ? 0 : brush();
    cv.setPointerCapture(e.pointerId); e.preventDefault();
    if (tool === 'select') {
      if (E.sel && inSel(c)) { liftSel(); E.drag = { move: true, start: c, ox: E.float.x, oy: E.float.y }; }
      else { commitFloat(); E.sel = null; E.drag = { selecting: true, start: c }; E.sel = normRect(c, c); }
      draw(); return;
    }
    commitFloat(); E.sel = null;
    if (tool === 'pick') {
      if (inb(c.x, c.y)) { var pv2 = E.px[idx(c.x, c.y)]; if (pv2) { E.curHex = pv2 > 1 ? E.pal[pv2 - 2] : null; renderPanel(); A.toast(E.curHex ? '色 ' + E.curHex + ' を取りました' : '単色（文字色）を取りました'); } }
      setTool('pen'); return;
    }
    if (tool === 'pen' || tool === 'eraser') {
      pushUndo();
      var v = tool === 'eraser' ? 0 : val;
      E.drag = { stroke: true, val: v, last: c, changed: false };
      if (inb(c.x, c.y)) { E.px[idx(c.x, c.y)] = v; E.drag.changed = true; }
      draw();
    } else if (tool === 'fill') {
      pushUndo();
      if (floodFill(c.x, c.y, val)) afterChange(); else { E.undo.pop(); updateBtns(); }
    } else if (tool === 'line' || tool === 'rect') {
      E.drag = { shape: tool, start: c, val: val };
      E.preview = { cells: shapeCells(tool, c, c, E.fillRect), val: val }; draw();
    }
  }
  function onMove(e) {
    var d = E.drag;
    if (!d) { var h = cellAt(e); E.hover = inb(h.x, h.y) ? h : null; info(h); if (E.cp !== null && E.tool !== 'hand') draw(); return; }
    if (d.pan) { sc.scrollLeft = d.sl - (e.clientX - d.x); sc.scrollTop = d.st - (e.clientY - d.y); return; }
    var c = cellAt(e);
    if (d.stroke) {
      bres(d.last.x, d.last.y, c.x, c.y, function (x, y) { if (inb(x, y)) { E.px[idx(x, y)] = d.val; d.changed = true; } });
      d.last = c; draw();
    } else if (d.shape) {
      E.preview = { cells: shapeCells(d.shape, d.start, c, E.fillRect), val: d.val }; draw();
    } else if (d.selecting) { E.sel = normRect(d.start, c); draw(); }
    else if (d.move) {
      var dx = c.x - d.start.x, dy = c.y - d.start.y;
      E.float.x = d.ox + dx; E.float.y = d.oy + dy; E.sel.x = E.float.x; E.sel.y = E.float.y; draw();
    }
    info(c);
  }
  function onUp(e) {
    var d = E.drag; if (!d) return;
    E.drag = null;
    try { cv.releasePointerCapture(e.pointerId); } catch (x) { /* 無視 */ }
    if (d.stroke) { if (d.changed) afterChange(); else { E.undo.pop(); updateBtns(); } }
    else if (d.shape) {
      var cells = E.preview ? E.preview.cells : [];
      E.preview = null; pushUndo();
      cells.forEach(function (p) { if (inb(p[0], p[1])) E.px[idx(p[0], p[1])] = d.val; });
      afterChange();
    } else if (d.selecting) {
      if (E.sel && E.sel.w * E.sel.h <= 1 && !d.moved) { /* 1マスの選択はそのまま許可 */ }
      updateBtns(); draw();
    } else if (d.move) { updateBtns(); draw(); }
    info(cellAt(e));
  }
  function info(c) {
    var el = $('#edInfo'); if (!el) return;
    var t = inb(c.x, c.y) ? '(' + c.x + ', ' + (E.base - c.y - 1) + ')' : '';
    if (E.sel) t += '　選択 ' + E.sel.w + '×' + E.sel.h;
    el.textContent = t;
  }

  /* ================= ズーム・ツール ================= */
  function setZoom(z) {
    var cap = Math.floor(8000 / Math.max(E.w, E.h));
    E.zoom = Math.max(2, Math.min(Math.min(64, cap), Math.round(z)));
    $('#edZoom').textContent = Math.round(E.zoom / 16 * 100) + '%';
    layout();
  }
  function fit() {
    var z = Math.floor(Math.min((sc.clientWidth - 56) / E.w, (sc.clientHeight - 56) / E.h));
    setZoom(Math.max(4, Math.min(48, z || 16)));
  }
  function setTool(t) {
    if (t !== 'select' && E.tool === 'select') { commitFloat(); E.sel = null; }
    E.tool = t;
    root.querySelectorAll('[data-tool]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.tool === t)); });
    cv.style.touchAction = t === 'hand' ? 'auto' : 'none';
    cv.style.cursor = t === 'hand' ? 'grab' : 'crosshair';
    $('#edFillWrap').hidden = t !== 'rect';
    draw();
  }
  function updateBtns() {
    if (!built) return;
    $('[data-a=undo]').disabled = !E.undo.length; $('[data-a=redo]').disabled = !E.redo.length;
    $('[data-a=paste]').disabled = !clip;
    var hasSel = !!(E.sel || E.float);
    ['cut', 'delete'].forEach(function (a) { $('[data-a=' + a + ']').disabled = !hasSel; });
  }

  /* ---- 前後のグリフ ---- */
  function step(dir) {
    var list = A.registered(), i = list.indexOf(E.cp);
    if (i < 0 || !list.length) return;
    var n = list[Math.max(0, Math.min(list.length - 1, i + dir))];
    if (n !== E.cp) open(n);
  }

  /* ================= パネル・プレビュー ================= */
  function renderPanel() {
    var g = glyph(), el = $('#edPanelBody');
    if (!g) { el.innerHTML = ''; return; }
    $('#edTitle').textContent = FS.Custom ? FS.Custom.title(A.project(), E.cp) : String.fromCodePoint(E.cp) + '　U+' + hex(E.cp);
    var st = g.status;
    el.innerHTML =
      '<label><span>文字幅（units）</span><input type="number" step="1" data-p="advance" value="' + g.advance + '"></label>' +
      '<button data-p-act="fitw">文字幅をグリッド幅に合わせる（' + E.w * E.unit + '）</button>' +
      '<p class="help">左サイドベアリング ' + g.lsb + ' ／ 右サイドベアリング ' + g.rsb + '（絵に合わせて自動計算）</p>' +
      '<label><span>編集状態</span><select data-p="status">' + [['empty', '未着手'], ['wip', '編集中'], ['done', '完成']].map(function (s) {
        return '<option value="' + s[0] + '"' + (st === s[0] ? ' selected' : '') + '>' + s[1] + '</option>';
      }).join('') + '</select></label>' +
      '<p class="help">グリッド ' + E.w + '×' + E.h + ' ／ 1ピクセル = ' + E.unit + ' units</p>' + colorPanel();
  }
  function colorPanel() {
    var proj = (A.project().settings && A.project().settings.palette) || [], list = E.pal.slice();
    proj.forEach(function (c) { if (list.indexOf(c) < 0) list.push(c); });
    var h = '<h3>色（カラー絵文字用）</h3><div class="pcols"><button data-pcol="" class="pcol' + (!E.curHex ? ' on' : '') + '" title="単色（文字色）">単色</button>';
    list.forEach(function (c) { h += '<button data-pcol="' + c + '" class="pcol' + (E.curHex === c ? ' on' : '') + '" style="background:' + c + '" title="' + c + '" aria-label="' + c + '"></button>'; });
    h += '</div><div class="row"><input type="color" id="pColNew" value="' + (E.curHex || '#e53935') + '" aria-label="新しい色"><button data-p-act="addcol">この色を使う</button></div>' +
      '<p class="help">色を選んで描くと、そのピクセルに色が付きます。右クリックと消しゴムは消去、スポイト（I）で色を拾えます。色付きのピクセルがあるグリフは、書き出しでカラーフォントになります（色に対応しないソフトでは単色）。</p>';
    return h;
  }
  function schedulePreview() {
    if (pvRaf) return;
    pvRaf = requestAnimationFrame(function () { pvRaf = 0; paintPreview(); });
  }
  function paintPreview() {
    if (!built || E.cp === null) return;
    var P = A.project(), m = P.metrics, g = glyph(), c = colors();
    if (!g) return;
    var outline = pixelOutline(dataOf()), em = (m.ascender - m.descender) || 1;
    [24, 48, 96].forEach(function (size, i) {
      var cvp = $('#edPv' + i), dpr = window.devicePixelRatio || 1;
      var s = size / em, W = Math.max(size, Math.ceil(g.advance * s)) + 8, H = size + 8;
      cvp.style.width = W + 'px'; cvp.style.height = H + 'px';
      cvp.width = Math.round(W * dpr); cvp.height = Math.round(H * dpr);
      var x = cvp.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
      x.clearRect(0, 0, W, H);
      var oy = 4 + m.ascender * s;
      x.strokeStyle = c.line; x.strokeRect(4.5, 4.5, g.advance * s, size);
      x.strokeStyle = c.guide; x.beginPath(); x.moveTo(0, Math.round(oy) + .5); x.lineTo(W, Math.round(oy) + .5); x.stroke();
      var cl = FS.colorLayers && FS.colorLayers({ mode: 'pixel', data: dataOf() });
      if (cl) cl.forEach(function (Lc) { x.fillStyle = Lc.color || c.ink; drawOutline(x, Lc.outline, 4, oy, s); });
      else { x.fillStyle = c.ink; drawOutline(x, outline, 4, oy, s); }
    });
  }

  /* ================= 組み立て ================= */
  function build() {
    root = document.getElementById('v-editor');
    var tools = TOOLS.map(function (t) { return '<button data-tool="' + t[0] + '" title="' + t[1] + '（' + t[2] + '）" aria-pressed="false">' + t[1] + '</button>'; }).join('');
    root.innerHTML =
      '<div class="ed"><div class="edbar">' +
      '<div class="grp"><button data-a="back">← 一覧へ</button><button data-a="prev" title="前のグリフ（PageUp）">‹</button><b id="edTitle" class="edtitle"></b><button data-a="next" title="次のグリフ（PageDown）">›</button></div>' +
      '<div class="grp">' + tools + '<label id="edFillWrap" class="chk" hidden><input type="checkbox" id="edFill"> 塗りつぶす</label></div>' +
      '<div class="grp"><button data-a="undo" title="元に戻す（Ctrl+Z）">元に戻す</button><button data-a="redo" title="やり直し（Ctrl+Y）">やり直し</button></div>' +
      '<div class="grp"><button data-a="cut" title="切り取り（Ctrl+X）">切り取り</button><button data-a="copy" title="コピー（Ctrl+C）。選択がなければグリフ全体">コピー</button><button data-a="paste" title="貼り付け（Ctrl+V）">貼り付け</button><button data-a="delete" title="選択範囲を削除（Delete）">削除</button>' +
      '<button data-a="fliph">左右反転</button><button data-a="flipv">上下反転</button></div>' +
      '<div class="grp"><button data-a="zoomout" title="縮小（-）">−</button><span id="edZoom" class="zoomv"></span><button data-a="zoomin" title="拡大（+）">＋</button><button data-a="fit" title="画面に合わせる（0）">合わせる</button>' +
      '<button data-a="grid" aria-pressed="true" title="グリッド表示（Shift+G）">グリッド</button><button data-a="ref" aria-pressed="false" title="参考の文字を薄く重ねる">参考文字</button>' +
      '<button data-a="size">グリッドサイズ…</button><button data-a="clear">全消去</button></div>' +
      '<span id="edInfo" class="edinfo"></span></div>' +
      '<div class="edmain"><div class="edscroll" id="edScroll"><div class="edinner"><canvas id="edCv"></canvas></div></div>' +
      '<aside class="edpanel"><h3>グリフの設定</h3><div id="edPanelBody" class="edfields"></div>' +
      '<h3>実寸プレビュー</h3><div class="pvs"><canvas id="edPv0"></canvas><canvas id="edPv1"></canvas><canvas id="edPv2"></canvas></div>' +
      '<p class="help">左クリック: 描く／右クリック: 消す。選択ツールで範囲を選ぶと、ドラッグで移動、矢印キーで1マス移動、Ctrl+C/X/Vでコピー・切り取り・貼り付け。Spaceを押しながらドラッグでスクロール。Shift+矢印で絵全体を移動。</p></aside></div></div>' +
      '<div id="edEmpty" class="noproj" hidden>グリフ一覧で文字をダブルクリック（または選択して「ピクセルで編集」）すると、ここで編集できます。</div>';
    cv = $('#edCv'); ctx = cv.getContext('2d'); sc = $('#edScroll');
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onUp);
    cv.addEventListener('pointerleave', function () { if (!E.drag) { E.hover = null; draw(); } });
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    sc.addEventListener('wheel', function (e) {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault(); setZoom(E.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15) + (e.deltaY < 0 ? 0.5 : -0.5));
    }, { passive: false });
    root.addEventListener('click', onClick);
    $('#edFill').addEventListener('change', function (e) { E.fillRect = e.target.checked; });
    $('#edPanelBody').addEventListener('change', onPanelChange);
    $('#edPanelBody').addEventListener('click', function (e) {
      var b = e.target.closest('[data-pcol], [data-p-act]'); if (!b) return;
      if (b.dataset.pcol !== undefined) { E.curHex = b.dataset.pcol || null; renderPanel(); }
      else if (b.dataset.pAct === 'addcol') { var hx = $('#pColNew').value.toLowerCase(); if (/^#[0-9a-f]{6}$/.test(hx)) { E.curHex = hx; renderPanel(); } }
      else if (b.dataset.pAct === 'fitw') { var g = glyph(); g.advance = E.w * E.unit; afterChange(); }
    });
    if (window.ResizeObserver) new ResizeObserver(function () { draw(); }).observe(sc);
    new MutationObserver(function () { C = null; draw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    document.addEventListener('keydown', onKey);
    document.addEventListener('keyup', function (e) {
      if (e.code === 'Space' && E.space) { E.space = false; cv.style.cursor = E.tool === 'hand' ? 'grab' : 'crosshair'; }
    });
    built = true;
  }

  function onClick(e) {
    var t = e.target.closest('[data-tool]');
    if (t) { setTool(t.dataset.tool); return; }
    var b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
    var a = b.dataset.a;
    if (a === 'back') { A.switchView('glyphs'); }
    else if (a === 'prev') step(-1); else if (a === 'next') step(1);
    else if (a === 'undo') undo(); else if (a === 'redo') redo();
    else if (a === 'cut') copySel(true); else if (a === 'copy') copySel(false);
    else if (a === 'paste') paste(); else if (a === 'delete') clearSel();
    else if (a === 'fliph') flip(true); else if (a === 'flipv') flip(false);
    else if (a === 'zoomin') setZoom(E.zoom + Math.max(1, Math.round(E.zoom * .25)));
    else if (a === 'zoomout') setZoom(E.zoom - Math.max(1, Math.round(E.zoom * .25)));
    else if (a === 'fit') fit();
    else if (a === 'grid') { E.grid = !E.grid; b.setAttribute('aria-pressed', String(E.grid)); draw(); }
    else if (a === 'ref') { E.ref = !E.ref; b.setAttribute('aria-pressed', String(E.ref)); draw(); }
    else if (a === 'size') gridDialog();
    else if (a === 'clear') {
      A.ask('全消去', 'このグリフの絵をすべて消します（「元に戻す」で戻せます）。', '消す', true).then(function (ok) {
        if (!ok) return; commitFloat(); pushUndo(); E.px.fill(0); E.sel = null; afterChange();
      });
    }
  }

  function onPanelChange(e) {
    var t = e.target, k = t.dataset.p, g = glyph(); if (!k || !g) return;
    if (k === 'status') { g.status = t.value; }
    else if (k === 'advance') {
      var v = Math.round(Number(t.value));
      if (t.value === '' || !isFinite(v) || v < 0 || v > 100000) { A.toast('文字幅は0以上の数値で入力してください', true); renderPanel(); return; }
      g.advance = v;
    }
    sync(); renderPanel(); draw();
  }

  function onKey(e) {
    if (A.view() !== 'editor' || E.cp === null || document.getElementById('dlg').open) return;
    var tg = e.target; if (tg && (tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT' || (tg.tagName === 'INPUT' && tg.type !== 'checkbox'))) return;
    var mod = e.ctrlKey || e.metaKey, k = e.key, kl = k.length === 1 ? k.toLowerCase() : k;
    if (mod && kl === 's') return; // 保存はapp側
    if (mod) {
      if (kl === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
      else if (kl === 'y') { e.preventDefault(); redo(); }
      else if (kl === 'c') { e.preventDefault(); copySel(false); }
      else if (kl === 'x') { e.preventDefault(); copySel(true); }
      else if (kl === 'v') { e.preventDefault(); paste(); }
      else if (kl === 'a') { e.preventDefault(); commitFloat(); E.sel = { x: 0, y: 0, w: E.w, h: E.h }; setTool('select'); updateBtns(); draw(); }
      return;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      if (!E.space) { E.space = true; cv.style.cursor = 'grab'; }
      return;
    }
    var arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (arrows[k]) { e.preventDefault(); nudge(arrows[k][0], arrows[k][1], e.shiftKey); updateBtns(); return; }
    if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); clearSel(); updateBtns(); }
    else if (k === 'Escape') { commitFloat(); E.sel = null; updateBtns(); draw(); }
    else if (k === 'Enter') { commitFloat(); updateBtns(); }
    else if (k === 'PageUp') { e.preventDefault(); step(-1); }
    else if (k === 'PageDown') { e.preventDefault(); step(1); }
    else if (k === '+' || k === '=') setZoom(E.zoom + Math.max(1, Math.round(E.zoom * .25)));
    else if (k === '-') setZoom(E.zoom - Math.max(1, Math.round(E.zoom * .25)));
    else if (k === '0') fit();
    else if (k === 'G') { E.grid = !E.grid; $('[data-a=grid]').setAttribute('aria-pressed', String(E.grid)); draw(); }
    else {
      var map = { b: 'pen', e: 'eraser', g: 'fill', l: 'line', r: 'rect', m: 'select', h: 'hand' };
      if (map[kl] && k === kl) setTool(map[kl]);
    }
  }

  /* ================= 公開API ================= */
  function open(cp) {
    var P = A.project(); if (!P) return;
    if (!P.glyphs[cp]) A.register(cp);
    var g = P.glyphs[cp]; if (!g) return;
    function go() {
      if (built && E.cp !== null) commitFloat();
      loadGlyph(cp); A.select(cp); A.kind('pixel');
      if (A.view() !== 'editor') A.switchView('editor'); else show();
    }
    if (g.mode && g.mode !== 'pixel') {
      A.ask('編集方式の変更', 'このグリフは別の方式で作られています。ピクセルで描き直すと、今の輪郭は置き換わります。続けますか？', '置き換える', true).then(function (ok) {
        if (!ok) return;
        g.mode = null; g.data = null; g.outline = []; go();
      });
    } else go();
  }
  function show() {
    if (!built) build();
    var P = A.project();
    if (E.cp !== null) { var g0 = P && P.glyphs[E.cp]; if (!g0 || (g0.mode && g0.mode !== 'pixel')) E.cp = null; }
    if (E.cp === null) {
      var d = A.pickDefault();
      if (d !== null && (!P.glyphs[d].mode || P.glyphs[d].mode === 'pixel')) { loadGlyph(d); }
    }
    var has = E.cp !== null;
    root.querySelector('.ed').hidden = !has; $('#edEmpty').hidden = has;
    if (!has) return;
    $('#edFill').checked = E.fillRect;
    setTool(E.tool); renderPanel(); updateBtns();
    requestAnimationFrame(function () { fit(); });
  }
  function hide() { if (built && E.cp !== null) { commitFloat(); } }
  function reset() { E.cp = null; E.sel = null; E.float = null; hist.clear(); }

  FS.PixelEditor = {
    init: function (app) { A = app; },
    open: open, show: show, hide: hide, reset: reset,
    current: function () { return E.cp; }
  };
})();

/* ============================================================
 * ===== ファイル: vector-editor.js (元 fontstudio-vector-editor.js) =====
 * ============================================================ */
;/* Font Studio — vector-editor.js : Phase 3 ベクターエディター */
(function () {
  'use strict';
  var FS = window.FS = window.FS || {};
  var hex = FS.hex;
  var A = null;

  /* ================= 幾何 ================= */
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function copyNode(n) { return { x: n.x, y: n.y, ix: n.ix == null ? null : n.ix, iy: n.iy == null ? null : n.iy, ox: n.ox == null ? null : n.ox, oy: n.oy == null ? null : n.oy, t: n.t || 'c' }; }
  function mkNode(x, y) { return { x: x, y: y, ix: null, iy: null, ox: null, oy: null, t: 'c' }; }
  function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }

  function segCtrl(a, b) {
    if (a.ox == null && b.ix == null) return null;
    return [a.ox != null ? a.ox : a.x, a.oy != null ? a.oy : a.y, b.ix != null ? b.ix : b.x, b.iy != null ? b.iy : b.y];
  }
  function cubAt(a, c, b, t) {
    var u = 1 - t, w0 = u * u * u, w1 = 3 * u * u * t, w2 = 3 * u * t * t, w3 = t * t * t;
    return [w0 * a.x + w1 * c[0] + w2 * c[2] + w3 * b.x, w0 * a.y + w1 * c[1] + w2 * c[3] + w3 * b.y];
  }
  /* パスを折れ線に変換（閉じたパスは始点を繰り返さない） */
  function flatten(p) {
    var N = p.nodes, n = N.length, pts = [];
    if (!n) return pts;
    pts.push([N[0].x, N[0].y]);
    var segs = p.closed ? n : n - 1;
    for (var i = 0; i < segs; i++) {
      var a = N[i], b = N[(i + 1) % n], c = segCtrl(a, b), last = p.closed && i === n - 1;
      if (!c) { if (!last) pts.push([b.x, b.y]); continue; }
      var len = Math.hypot(c[0] - a.x, c[1] - a.y) + Math.hypot(c[2] - c[0], c[3] - c[1]) + Math.hypot(b.x - c[2], b.y - c[3]);
      var steps = Math.max(6, Math.min(48, Math.ceil(len / 20)));
      for (var k = 1; k <= steps; k++) {
        if (last && k === steps) break;
        pts.push(cubAt(a, c, b, k / steps));
      }
    }
    return pts;
  }
  function area(pts) {
    var s = 0, n = pts.length;
    for (var i = 0; i < n; i++) { var p = pts[i], q = pts[(i + 1) % n]; s += p[0] * q[1] - q[0] * p[1]; }
    return s / 2;
  }
  function bboxPts(pts) {
    if (!pts.length) return null;
    var b = { minx: 1e18, miny: 1e18, maxx: -1e18, maxy: -1e18 };
    pts.forEach(function (p) {
      if (p[0] < b.minx) b.minx = p[0]; if (p[0] > b.maxx) b.maxx = p[0];
      if (p[1] < b.miny) b.miny = p[1]; if (p[1] > b.maxy) b.maxy = p[1];
    });
    return b;
  }
  function inPoly(pts, x, y) { // nonzero winding
    var wn = 0, n = pts.length;
    for (var i = 0; i < n; i++) {
      var a = pts[i], b = pts[(i + 1) % n];
      if (a[1] <= y) { if (b[1] > y && (b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1]) > 0) wn++; }
      else if (b[1] <= y && (b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1]) < 0) wn--;
    }
    return wn !== 0;
  }
  function distSeg(p, a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    var t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
    return { d: Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy), t: t };
  }
  function reverseNodes(ns) {
    return ns.slice().reverse().map(function (n) {
      var m = copyNode(n), tx = m.ix, ty = m.iy;
      m.ix = m.ox; m.iy = m.oy; m.ox = tx; m.oy = ty; return m;
    });
  }
  function orientCW(poly) { return area(poly) > 0 ? poly.slice().reverse() : poly; }
  function circle(v, r) {
    var out = [], N = 14;
    for (var k = 0; k < N; k++) { var a = -k * 2 * Math.PI / N; out.push([v[0] + r * Math.cos(a), v[1] + r * Math.sin(a)]); }
    return out;
  }

  /* 線（ストローク）を塗りの輪郭に展開。重なりはnonzeroで結合される（すべて時計回り）。 */
  function strokePieces(p) {
    var pts = flatten(p), hw = p.stroke / 2, out = [], i;
    var q = [];
    pts.forEach(function (pt) { if (!q.length || dist(pt, q[q.length - 1]) > 1e-6) q.push(pt); });
    var closed = p.closed && q.length > 2;
    if (closed && dist(q[0], q[q.length - 1]) < 1e-6) q.pop();
    var n = q.length; if (n < 2) return out;
    var segs = closed ? n : n - 1, dirs = [];
    for (i = 0; i < segs; i++) {
      var a0 = q[i], b0 = q[(i + 1) % n], L = Math.hypot(b0[0] - a0[0], b0[1] - a0[1]) || 1;
      dirs.push([(b0[0] - a0[0]) / L, (b0[1] - a0[1]) / L]);
    }
    for (i = 0; i < segs; i++) {
      var a = q[i].slice(), b = q[(i + 1) % n].slice(), d = dirs[i];
      if (!closed && p.cap === 'square') {
        if (i === 0) { a[0] -= d[0] * hw; a[1] -= d[1] * hw; }
        if (i === segs - 1) { b[0] += d[0] * hw; b[1] += d[1] * hw; }
      }
      var nx = -d[1] * hw, ny = d[0] * hw;
      out.push([[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]]);
    }
    for (i = closed ? 0 : 1; i < (closed ? n : n - 1); i++) {
      var d1 = dirs[(i - 1 + segs) % segs], d2 = dirs[i % segs], v = q[i];
      var cross = d1[0] * d2[1] - d1[1] * d2[0], dot = d1[0] * d2[0] + d1[1] * d2[1];
      if (Math.abs(cross) < 0.05 && dot > 0) continue;
      if (p.join === 'round' || !p.join) { out.push(circle(v, hw)); continue; }
      var sg = cross > 0 ? -1 : 1;
      var a1 = [v[0] + sg * (-d1[1]) * hw, v[1] + sg * d1[0] * hw], a2 = [v[0] + sg * (-d2[1]) * hw, v[1] + sg * d2[0] * hw];
      var poly = [v, a1, a2];
      if (p.join === 'miter') {
        var k = 1 + dot;
        if (k > 1e-6) {
          var mp = [v[0] + sg * (-d1[1] - d2[1]) * hw / k, v[1] + sg * (d1[0] + d2[0]) * hw / k];
          if (dist(mp, v) <= 4 * hw) poly = [v, a1, mp, a2];
        }
      }
      out.push(poly);
    }
    if (!closed && (p.cap === 'round' || !p.cap)) { out.push(circle(q[0], hw)); out.push(circle(q[n - 1], hw)); }
    return out.map(orientCW);
  }

  /* ベクターデータ → フォント出力用の共通輪郭（外側=時計回り、穴=反時計回り） */
  function vectorOutline(data) {
    var out = [];
    data.layers.forEach(function (L) {
      if (!L.visible) return;
      L.paths.forEach(function (p) {
        var n = p.nodes.length;
        if (p.fill && n >= 3) {
          var ar = area(flatten(p)), nodes = p.nodes.map(copyNode);
          if ((ar < 0) !== !p.hole) nodes = reverseNodes(nodes);
          out.push({ closed: true, nodes: nodes });
        }
        if (p.stroke > 0 && n >= 2) strokePieces(p).forEach(function (poly) {
          out.push({ closed: true, nodes: poly.map(function (pt) { return { x: pt[0], y: pt[1] }; }) });
        });
      });
    });
    return out;
  }
  function outlineBBox(o) {
    var all = [];
    o.forEach(function (c) { flatten(c).forEach(function (p) { all.push(p); }); });
    return bboxPts(all);
  }

  /* ピクセルの輪郭 → ベクターデータ */
  function dataFromOutline(outline) {
    var paths = outline.map(function (c, i) {
      var nodes = c.nodes.map(copyNode), ar = area(flatten({ nodes: nodes, closed: true }));
      return { id: 'p' + (i + 1), closed: true, fill: true, hole: ar > 0, stroke: 0, cap: 'round', join: 'round', nodes: nodes };
    });
    return { layers: [{ id: 'l1', name: 'レイヤー1', visible: true, locked: false, paths: paths }], active: 'l1', nextId: paths.length + 2 };
  }
  /* 色付きレイヤー: 色の付いたレイヤーが1つでもあれば [{color, alpha, outline}]（下から順）、なければ null */
  FS.colorLayers = function (g) {
    if (g && g.mode === 'pixel' && g.data && g.data.cols && Array.isArray(g.data.pal)) {
      var d = g.data, grp = {}, ci, y, x;
      for (y = 0; y < d.h; y++) for (x = 0; x < d.w; x++) if (d.rows[y].charCodeAt(x) === 49) {
        ci = d.cols[y].charCodeAt(x) - 48; if (ci < 0 || ci > d.pal.length) ci = 0;
        if (!grp[ci]) { grp[ci] = []; for (var r = 0; r < d.h; r++) grp[ci].push(new Array(d.w + 1).join('0').split('')); }
        grp[ci][y][x] = '1';
      }
      var res = [], some = false;
      Object.keys(grp).map(Number).sort(function (a, b) { return a - b; }).forEach(function (k) {
        var o = FS.pixel.outline({ w: d.w, h: d.h, base: d.base, unit: d.unit, rows: grp[k].map(function (r) { return r.join(''); }) });
        if (k > 0) some = true;
        if (o.length) res.push({ color: k > 0 ? d.pal[k - 1] : null, alpha: 1, outline: o });
      });
      return some ? res : null;
    }
    if (!g || g.mode !== 'vector' || !g.data || !Array.isArray(g.data.layers)) return null;
    var out = [], any = false;
    g.data.layers.forEach(function (L) {
      if (!L.visible) return;
      var o = vectorOutline({ layers: [L] }); if (!o.length) return;
      if (L.color) any = true;
      out.push({ color: L.color || null, alpha: L.alpha == null ? 1 : L.alpha, outline: o });
    });
    return any ? out : null;
  };
  function dataFromColorLayers(cl) {
    var n = 1, layers = cl.map(function (Lc, i) {
      var L = dataFromOutline(Lc.outline).layers[0]; L.id = 'l' + (i + 1); L.name = (Lc.color ? '色' : 'レイヤー') + (i + 1); if (Lc.color) L.color = Lc.color;
      L.paths.forEach(function (p) { p.id = 'p' + (n++); }); return L;
    });
    return { layers: layers, active: layers[layers.length - 1].id, nextId: n + layers.length + 5 };
  }
  FS.vector = { dataFromOutline: dataFromOutline, outline: vectorOutline, flatten: flatten, strokePieces: strokePieces, bbox: outlineBBox };

  /* ================= エディター状態 ================= */
  var TOOLS = [
    ['select', '選択', 'V'], ['node', 'ノード', 'A'], ['pen', 'ペン', 'P'], ['line', '直線', 'L'],
    ['rect', '四角', 'R'], ['ellipse', '楕円', 'O'], ['poly', '多角形', 'N'], ['hand', '移動', 'H']
  ];
  var V = {
    cp: null, data: null, undo: [], redo: [], opOpen: false,
    s: 0.3, ox: 0, oy: 0, w: 0, h: 0, dpr: 1,
    tool: 'select', selPaths: [], selNodes: [], grid: true, snap: true, step: 25, ref: false,
    pen: null, drag: null, pointers: new Map(), gest: null, space: false,
    sides: 5, radius: 0, newFill: true, newStroke: 0, preview: null, marquee: null, mp: null, outline: null
  };
  var hist = new Map(), clipP = null, built = false, root, cv, ctx, wrap, C = null, raf = 0, pvRaf = 0;
  var $ = function (s) { return root.querySelector(s); };

  function glyph() { var P = A.project(); return P && V.cp !== null ? P.glyphs[V.cp] : null; }
  function metrics() { return A.project().metrics; }
  function newId(pre) { return pre + (V.data.nextId++); }
  function layers() { return V.data.layers; }
  function activeLayer() {
    var L = layers(), i;
    for (i = 0; i < L.length; i++) if (L[i].id === V.data.active) return L[i];
    return L[0];
  }
  function editable(l) { return l.visible && !l.locked; }
  function eachPath(fn, onlyEditable) {
    layers().forEach(function (L) {
      if (onlyEditable ? !editable(L) : !L.visible) return;
      L.paths.slice().forEach(function (p) { fn(p, L); });
    });
  }
  function layerOf(p) { var L = layers(); for (var i = 0; i < L.length; i++) if (L[i].paths.indexOf(p) >= 0) return L[i]; return null; }
  function mkPath(nodes, closed, o) {
    o = o || {};
    return { id: newId('p'), closed: !!closed, fill: o.fill !== undefined ? o.fill : V.newFill, hole: false,
      stroke: o.stroke !== undefined ? o.stroke : V.newStroke, cap: 'round', join: 'round', nodes: nodes };
  }
  function targetLayer() {
    var L = activeLayer();
    if (!L || !editable(L)) { A.toast('アクティブなレイヤーが非表示かロックされています', true); return null; }
    return L;
  }

  /* ---- 座標変換 ---- */
  function X(x) { return V.ox + x * V.s; }
  function Y(y) { return V.oy - y * V.s; }
  function toS(e) { var r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  function toU(e) { var s = toS(e); return [(s[0] - V.ox) / V.s, (V.oy - s[1]) / V.s]; }

  /* ---- 履歴 ---- */
  function begin() { V.undo.push(JSON.stringify(V.data)); if (V.undo.length > 100) V.undo.shift(); V.redo.length = 0; V.opOpen = true; }
  function endOp(changed) {
    if (!V.opOpen) { if (changed) afterChange(); return; }
    V.opOpen = false;
    if (!changed) V.undo.pop(); else afterChange();
    updateBtns();
  }
  function abortOp() {
    if (!V.opOpen) return;
    V.data = JSON.parse(V.undo.pop()); V.opOpen = false; V.pen = null; V.drag = null; clearSel(); V.outline = null; draw();
  }
  function mutate(fn) { finishPen(); begin(); fn(); endOp(true); }
  function undo() {
    finishPen(); if (!V.undo.length) return;
    V.redo.push(JSON.stringify(V.data)); V.data = JSON.parse(V.undo.pop()); clearSel(); afterChange();
  }
  function redo() {
    finishPen(); if (!V.redo.length) return;
    V.undo.push(JSON.stringify(V.data)); V.data = JSON.parse(V.redo.pop()); clearSel(); afterChange();
  }
  function clearSel() { V.selPaths = []; V.selNodes = []; }
  function pruneSel() {
    V.selPaths = V.selPaths.filter(function (p) { return layerOf(p); });
    V.selNodes = V.selNodes.filter(function (s) { return layerOf(s.p) && s.p.nodes.indexOf(s.n) >= 0; });
  }
  function afterChange() { pruneSel(); V.outline = null; sync(); renderPanel(); updateBtns(); draw(); }

  function sync() {
    var g = glyph(); if (!g) return;
    var o = vectorOutline(V.data);
    g.mode = 'vector'; g.data = clone(V.data); g.outline = o;
    var bb = outlineBBox(o);
    if (bb) {
      g.lsb = Math.round(bb.minx); g.rsb = Math.round(g.advance - bb.maxx);
      if (g.status === 'empty') g.status = 'wip';
    }
    A.glyphChanged(V.cp); A.markDirty();
  }

  /* ---- 選択まわり ---- */
  function selBBox() {
    var pts = [];
    V.selPaths.forEach(function (p) { flatten(p).forEach(function (q) { pts.push(q); }); });
    return bboxPts(pts);
  }
  function pathBBox(p) { return bboxPts(flatten(p)); }
  function snapshotNodes(paths) { return paths.map(function (p) { return clone(p.nodes); }); }
  function restoreNodes(paths, orig) { paths.forEach(function (p, i) { p.nodes = clone(orig[i]); }); }
  function mapNodes(paths, orig, fn) {
    paths.forEach(function (p, i) {
      p.nodes = orig[i].map(function (n) {
        var m = copyNode(n), a = fn(n.x, n.y); m.x = a[0]; m.y = a[1];
        if (n.ix != null) { var b = fn(n.ix, n.iy); m.ix = b[0]; m.iy = b[1]; }
        if (n.ox != null) { var c = fn(n.ox, n.oy); m.ox = c[0]; m.oy = c[1]; }
        return m;
      });
    });
  }

  /* ---- スナップ ---- */
  function snapCands(skip) {
    var m = metrics(), g = glyph();
    var cx = [0, g ? g.advance : 0], cy = [0, m.ascender, m.descender, m.xHeight, m.capHeight];
    eachPath(function (p) {
      if (skip && skip.paths && skip.paths.indexOf(p) >= 0) return;
      p.nodes.forEach(function (n) { if (skip && skip.nodes && skip.nodes.indexOf(n) >= 0) return; cx.push(n.x); cy.push(n.y); });
    });
    return { x: cx, y: cy };
  }
  /* refsX/refsY: 動かす対象の基準値。戻り値は補正量 */
  function snapDelta(refsX, refsY, skip) {
    if (!V.snap) return [0, 0];
    var th = 7 / V.s, cands = snapCands(skip), out = [0, 0];
    [[refsX, cands.x, 0], [refsY, cands.y, 1]].forEach(function (a) {
      var best = null;
      a[0].forEach(function (r) {
        a[1].forEach(function (c) { var d = c - r; if (Math.abs(d) <= th && (best === null || Math.abs(d) < Math.abs(best))) best = d; });
      });
      if (best === null && V.grid && V.step > 0) { var r0 = a[0][0]; best = Math.round(r0 / V.step) * V.step - r0; }
      out[a[2]] = best || 0;
    });
    return out;
  }
  function snapPt(u, skip) { var d = snapDelta([u[0]], [u[1]], skip); return [u[0] + d[0], u[1] + d[1]]; }

  /* ---- ヒットテスト ---- */
  function hitPath(U, onlyEditable) {
    var tol = 8 / V.s, L = layers(), i, j;
    for (i = L.length - 1; i >= 0; i--) {
      if (onlyEditable ? !editable(L[i]) : !L[i].visible) continue;
      for (j = L[i].paths.length - 1; j >= 0; j--) {
        var p = L[i].paths[j], pts = flatten(p);
        if (pts.length < 2) continue;
        if ((p.fill || p.closed) && pts.length >= 3 && inPoly(pts, U[0], U[1])) return p;
        var near = p.stroke > 0 ? p.stroke / 2 + tol : tol, n = pts.length, segs = p.closed ? n : n - 1;
        for (var k = 0; k < segs; k++) if (distSeg(U, pts[k], pts[(k + 1) % n]).d <= near) return p;
      }
    }
    return null;
  }
  function hitNode(sp) {
    var L = layers(), i, j, k;
    for (i = L.length - 1; i >= 0; i--) {
      if (!editable(L[i])) continue;
      for (j = L[i].paths.length - 1; j >= 0; j--) {
        var p = L[i].paths[j];
        for (k = p.nodes.length - 1; k >= 0; k--) if (Math.hypot(X(p.nodes[k].x) - sp[0], Y(p.nodes[k].y) - sp[1]) <= 8) return { p: p, n: p.nodes[k], i: k };
      }
    }
    return null;
  }
  function hitHandle(sp) {
    for (var a = 0; a < V.selPaths.length; a++) {
      var p = V.selPaths[a];
      for (var k = 0; k < p.nodes.length; k++) {
        var n = p.nodes[k];
        if (n.ox != null && Math.hypot(X(n.ox) - sp[0], Y(n.oy) - sp[1]) <= 7) return { p: p, n: n, w: 'o' };
        if (n.ix != null && Math.hypot(X(n.ix) - sp[0], Y(n.iy) - sp[1]) <= 7) return { p: p, n: n, w: 'i' };
      }
    }
    return null;
  }
  function hitSegment(sp) {
    var best = null, L = layers();
    L.forEach(function (Ly) {
      if (!editable(Ly)) return;
      Ly.paths.forEach(function (p) {
        var N = p.nodes, n = N.length, segs = p.closed ? n : n - 1;
        for (var i = 0; i < segs; i++) {
          var a = N[i], b = N[(i + 1) % n], c = segCtrl(a, b);
          if (!c) {
            var d = distSeg(sp, [X(a.x), Y(a.y)], [X(b.x), Y(b.y)]);
            if (d.d <= 8 && (!best || d.d < best.d)) best = { p: p, i: i, t: d.t, d: d.d };
          } else {
            var prev = null;
            for (var k = 0; k <= 24; k++) {
              var q = cubAt(a, c, b, k / 24), cur = [X(q[0]), Y(q[1])];
              if (prev) { var dd = distSeg(sp, prev, cur); if (dd.d <= 8 && (!best || dd.d < best.d)) best = { p: p, i: i, t: (k - 1 + dd.t) / 24, d: dd.d }; }
              prev = cur;
            }
          }
        }
      });
    });
    return best;
  }

  /* ---- ノード操作 ---- */
  function lerp(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
  function splitSegment(p, i, t) {
    var N = p.nodes, n = N.length, a = N[i], b = N[(i + 1) % n], c = segCtrl(a, b), nn;
    if (!c) { var m = lerp([a.x, a.y], [b.x, b.y], t); nn = mkNode(m[0], m[1]); }
    else {
      var p0 = [a.x, a.y], p1 = [c[0], c[1]], p2 = [c[2], c[3]], p3 = [b.x, b.y];
      var q0 = lerp(p0, p1, t), q1 = lerp(p1, p2, t), q2 = lerp(p2, p3, t), r0 = lerp(q0, q1, t), r1 = lerp(q1, q2, t), mm = lerp(r0, r1, t);
      a.ox = q0[0]; a.oy = q0[1]; b.ix = q2[0]; b.iy = q2[1];
      nn = mkNode(mm[0], mm[1]); nn.ix = r0[0]; nn.iy = r0[1]; nn.ox = r1[0]; nn.oy = r1[1]; nn.t = 's';
    }
    N.splice(i + 1, 0, nn);
    return nn;
  }
  function makeSmooth(p, k) {
    var N = p.nodes, n = N.length, nd = N[k];
    var pr = (k > 0 || p.closed) ? N[(k - 1 + n) % n] : null, nx = (k < n - 1 || p.closed) ? N[(k + 1) % n] : null;
    var tx, ty, dp = 0, dn = 0;
    if (pr && nx) { tx = nx.x - pr.x; ty = nx.y - pr.y; } else if (nx) { tx = nx.x - nd.x; ty = nx.y - nd.y; } else if (pr) { tx = nd.x - pr.x; ty = nd.y - pr.y; } else return;
    var L = Math.hypot(tx, ty) || 1; tx /= L; ty /= L;
    if (pr) dp = Math.hypot(nd.x - pr.x, nd.y - pr.y) / 3;
    if (nx) dn = Math.hypot(nx.x - nd.x, nx.y - nd.y) / 3;
    if (pr || p.closed) { nd.ix = nd.x - tx * dp; nd.iy = nd.y - ty * dp; }
    if (nx) { nd.ox = nd.x + tx * dn; nd.oy = nd.y + ty * dn; }
    nd.t = 's';
  }
  function selByPath() {
    var m = new Map();
    V.selNodes.forEach(function (s) { if (!m.has(s.p)) m.set(s.p, []); m.get(s.p).push(s.n); });
    return m;
  }
  function opNodeAdd() {
    mutate(function () {
      var added = [];
      selByPath().forEach(function (ns, p) {
        var idxs = ns.map(function (n) { return p.nodes.indexOf(n); }).sort(function (a, b) { return b - a; });
        var n = p.nodes.length;
        idxs.forEach(function (i) {
          var nxt = (i + 1) % n;
          if (!p.closed && i === n - 1) return;
          if (ns.length > 1 && ns.indexOf(p.nodes[nxt]) < 0) return;
          added.push({ p: p, n: splitSegment(p, i, 0.5) });
        });
      });
      V.selNodes = added;
    });
  }
  function opNodeDelete() {
    mutate(function () {
      selByPath().forEach(function (ns, p) {
        p.nodes = p.nodes.filter(function (n) { return ns.indexOf(n) < 0; });
        if (p.nodes.length < 2) { var L = layerOf(p); if (L) L.paths.splice(L.paths.indexOf(p), 1); }
      });
      V.selNodes = [];
    });
  }
  function opSmooth(smooth) {
    mutate(function () {
      V.selNodes.forEach(function (s) {
        if (smooth) makeSmooth(s.p, s.p.nodes.indexOf(s.n));
        else { s.n.ix = s.n.iy = s.n.ox = s.n.oy = null; s.n.t = 'c'; }
      });
    });
  }
  function opSplit() {
    if (!V.selNodes.length) return;
    var s = V.selNodes[0], p = s.p, N = p.nodes, k = N.indexOf(s.n), L = layerOf(p);
    if (!p.closed && (k === 0 || k === N.length - 1)) { A.toast('端のノードでは分割できません', true); return; }
    mutate(function () {
      var idx = L.paths.indexOf(p);
      if (p.closed) {
        var rot = N.slice(k).concat(N.slice(0, k)).map(copyNode), tail = copyNode(rot[0]);
        rot[0].ix = rot[0].iy = null; tail.ox = tail.oy = null; rot.push(tail);
        p.nodes = rot; p.closed = false; V.selNodes = [];
      } else {
        var a = N.slice(0, k + 1).map(copyNode), b = N.slice(k).map(copyNode);
        a[a.length - 1].ox = a[a.length - 1].oy = null; b[0].ix = b[0].iy = null;
        p.nodes = a;
        var q = clone(p); q.id = newId('p'); q.nodes = b;
        L.paths.splice(idx + 1, 0, q); V.selNodes = [];
      }
    });
  }
  function opJoin() {
    if (V.selNodes.length !== 2) { A.toast('結合するには、開いたパスの端のノードを2つ選んでください', true); return; }
    var s1 = V.selNodes[0], s2 = V.selNodes[1], p1 = s1.p, p2 = s2.p;
    function endOf(p, n) { var i = p.nodes.indexOf(n); return !p.closed && (i === 0 || i === p.nodes.length - 1) ? i : -1; }
    var e1 = endOf(p1, s1.n), e2 = endOf(p2, s2.n);
    if (e1 < 0 || e2 < 0) { A.toast('開いたパスの端のノードを選んでください', true); return; }
    if (p1 === p2) {
      mutate(function () {
        var N = p1.nodes, f = N[0], l = N[N.length - 1];
        if (N.length > 2 && Math.hypot(f.x - l.x, f.y - l.y) < 0.5) { f.ix = l.ix; f.iy = l.iy; N.pop(); }
        p1.closed = true; V.selNodes = []; V.selPaths = [p1];
      });
      return;
    }
    var L1 = layerOf(p1), L2 = layerOf(p2);
    if (L1 !== L2) { A.toast('同じレイヤーのパス同士で結合してください', true); return; }
    mutate(function () {
      var a = p1.nodes, b = p2.nodes;
      if (e1 === 0 && a.length > 1) a = reverseNodes(a);
      if (e2 !== 0 || b.length === 1) { if (e2 !== 0) b = reverseNodes(b); }
      var last = a[a.length - 1], first = b[0];
      if (Math.hypot(last.x - first.x, last.y - first.y) < 0.5) {
        last.ox = first.ox; last.oy = first.oy; b = b.slice(1);
      }
      p1.nodes = a.concat(b);
      L2.paths.splice(L2.paths.indexOf(p2), 1);
      V.selPaths = [p1]; V.selNodes = [];
    });
  }
  function opToggleClosed() { mutate(function () { V.selPaths.forEach(function (p) { p.closed = !p.closed; }); }); }
  function opReverse() { mutate(function () { V.selPaths.forEach(function (p) { p.nodes = reverseNodes(p.nodes); }); }); }
  function opOrder(where) {
    mutate(function () {
      V.selPaths.forEach(function (p) {
        var L = layerOf(p), i = L.paths.indexOf(p); L.paths.splice(i, 1);
        if (where === 'front') L.paths.push(p); else if (where === 'back') L.paths.unshift(p);
        else if (where === 'up') L.paths.splice(Math.min(L.paths.length, i + 1), 0, p);
        else L.paths.splice(Math.max(0, i - 1), 0, p);
      });
    });
  }
  function opDeletePaths() {
    mutate(function () {
      V.selPaths.forEach(function (p) { var L = layerOf(p); if (L) L.paths.splice(L.paths.indexOf(p), 1); });
      V.selPaths = []; V.selNodes = [];
    });
  }
  function opCopy(cut) {
    var list = V.selPaths.length ? V.selPaths : (function () { var r = []; eachPath(function (p) { r.push(p); }); return r; })();
    if (!list.length) return;
    clipP = clone(list.map(function (p) { return { closed: p.closed, fill: p.fill, hole: p.hole, stroke: p.stroke, cap: p.cap, join: p.join, nodes: p.nodes }; }));
    A.toast(V.selPaths.length ? '選択したパスをコピーしました' : 'グリフ全体をコピーしました');
    if (cut && V.selPaths.length) opDeletePaths();
    updateBtns();
  }
  function opPaste(offset) {
    if (!clipP && !offset) { A.toast('貼り付けるものがありません（先にコピーしてください）', true); return; }
    var L = targetLayer(); if (!L) return;
    var src = offset ? V.selPaths.map(function (p) { return clone(p); }) : clone(clipP);
    if (!src.length) return;
    finishPen(); begin();
    var made = src.map(function (d) {
      var p = clone(d); p.id = newId('p');
      var o = offset ? V.step || 20 : 0;
      p.nodes.forEach(function (n) { n.x += o; n.y -= o; if (n.ix != null) { n.ix += o; n.iy -= o; } if (n.ox != null) { n.ox += o; n.oy -= o; } });
      L.paths.push(p); return p;
    });
    V.selPaths = made; V.selNodes = []; endOp(true);
  }

  /* ---- 変形 ---- */
  function transformSel(fn) {
    if (!V.selPaths.length) return;
    mutate(function () { mapNodes(V.selPaths, snapshotNodes(V.selPaths), fn); });
  }
  function nudge(dx, dy) {
    if (V.selNodes.length) {
      mutate(function () {
        V.selNodes.forEach(function (s) {
          var n = s.n; n.x += dx; n.y += dy;
          if (n.ix != null) { n.ix += dx; n.iy += dy; } if (n.ox != null) { n.ox += dx; n.oy += dy; }
        });
      });
    } else transformSel(function (x, y) { return [x + dx, y + dy]; });
  }

  /* ---- 図形 ---- */
  function shapeNodes(tool, a, b, shift) {
    var x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
    if (shift) {
      var sz = Math.max(x1 - x0, y1 - y0);
      if (b[0] >= a[0]) x1 = x0 + sz; else x0 = x1 - sz;
      if (b[1] >= a[1]) y1 = y0 + sz; else y0 = y1 - sz;
    }
    var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2, ry = (y1 - y0) / 2, K = 0.5522847498, N = [];
    if (tool === 'rect') {
      var r = Math.min(V.radius, rx, ry);
      if (r <= 0) return [mkNode(x0, y1), mkNode(x1, y1), mkNode(x1, y0), mkNode(x0, y0)];
      var k = r * (1 - K);
      function nd(x, y, ix, iy, ox, oy) { var q = mkNode(x, y); if (ix != null) { q.ix = ix; q.iy = iy; } if (ox != null) { q.ox = ox; q.oy = oy; } return q; }
      return [nd(x0 + r, y1, x0 + k, y1), nd(x1 - r, y1, null, null, x1 - k, y1), nd(x1, y1 - r, x1, y1 - k), nd(x1, y0 + r, null, null, x1, y0 + k),
        nd(x1 - r, y0, x1 - k, y0), nd(x0 + r, y0, null, null, x0 + k, y0), nd(x0, y0 + r, x0, y0 + k), nd(x0, y1 - r, null, null, x0, y1 - k)]
        .map(function (q) { return q; });
    }
    if (tool === 'ellipse') {
      var pts = [[cx, y1, 1, 0], [x1, cy, 0, -1], [cx, y0, -1, 0], [x0, cy, 0, 1]];
      pts.forEach(function (q) {
        var n = mkNode(q[0], q[1]); n.t = 's';
        // 時計回り：各点の進行方向 (q[2], q[3]) にハンドルを伸ばす
        var hx = q[2] * rx * K, hy = q[3] * ry * K;
        n.ox = q[0] + hx; n.oy = q[1] + hy; n.ix = q[0] - hx; n.iy = q[1] - hy; N.push(n);
      });
      return N;
    }
    var sides = Math.max(3, Math.min(32, V.sides | 0));
    for (var i = 0; i < sides; i++) {
      var ang = Math.PI / 2 - i * 2 * Math.PI / sides;
      N.push(mkNode(cx + rx * Math.cos(ang), cy + ry * Math.sin(ang)));
    }
    return N;
  }

  /* ================= 描画 ================= */
  function colors() {
    if (C) return C;
    var cs = getComputedStyle(document.documentElement), g = function (n) { return cs.getPropertyValue(n).trim(); };
    C = { ink: g('--ink'), bg: g('--cell'), line: g('--line'), accent: g('--accent'), guide: g('--guide'), muted: g('--muted'), panel: g('--panel'), font: g('--font') };
    return C;
  }
  function resizeCanvas() {
    var r = wrap.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    V.w = Math.max(10, r.width); V.h = Math.max(10, r.height); V.dpr = dpr;
    cv.style.width = V.w + 'px'; cv.style.height = V.h + 'px';
    cv.width = Math.round(V.w * dpr); cv.height = Math.round(V.h * dpr);
    draw();
  }
  function draw() { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; paint(); }); }
  function tracePath(c, p) {
    var N = p.nodes, n = N.length;
    if (!n) return;
    c.moveTo(X(N[0].x), Y(N[0].y));
    var segs = p.closed ? n : n - 1;
    for (var i = 0; i < segs; i++) {
      var a = N[i], b = N[(i + 1) % n], cc = segCtrl(a, b);
      if (cc) c.bezierCurveTo(X(cc[0]), Y(cc[1]), X(cc[2]), Y(cc[3]), X(b.x), Y(b.y));
      else c.lineTo(X(b.x), Y(b.y));
    }
    if (p.closed) c.closePath();
  }
  function paint() {
    if (!built || A.view() !== 'vector' || V.cp === null || !V.data) return;
    var c = colors(), W = V.w, H = V.h, m = metrics(), g = glyph(), s = V.s;
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.fillStyle = c.bg; ctx.fillRect(0, 0, W, H);
    // グリッド
    if (V.grid && V.step > 0 && V.step * s >= 7) {
      var st = V.step, ux0 = (0 - V.ox) / s, ux1 = (W - V.ox) / s, uy0 = (V.oy - H) / s, uy1 = V.oy / s;
      ctx.strokeStyle = c.line; ctx.globalAlpha = .7; ctx.lineWidth = 1; ctx.beginPath();
      for (var gx = Math.ceil(ux0 / st) * st, cnt = 0; gx <= ux1 && cnt < 600; gx += st, cnt++) { var xx = Math.round(X(gx)) + .5; ctx.moveTo(xx, 0); ctx.lineTo(xx, H); }
      for (var gy = Math.ceil(uy0 / st) * st, cnt2 = 0; gy <= uy1 && cnt2 < 600; gy += st, cnt2++) { var yy = Math.round(Y(gy)) + .5; ctx.moveTo(0, yy); ctx.lineTo(W, yy); }
      ctx.stroke(); ctx.globalAlpha = 1;
    }
    // ガイド
    function hl(y, col, dash) { var yy = Math.round(Y(y)) + .5; ctx.strokeStyle = col; ctx.setLineDash(dash || []); ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke(); ctx.setLineDash([]); }
    function vl(x, col, dash) { var xx = Math.round(X(x)) + .5; ctx.strokeStyle = col; ctx.setLineDash(dash || []); ctx.beginPath(); ctx.moveTo(xx, 0); ctx.lineTo(xx, H); ctx.stroke(); ctx.setLineDash([]); }
    ctx.lineWidth = 1.5;
    hl(0, c.guide); hl(m.ascender, c.muted, [4, 4]); hl(m.descender, c.muted, [4, 4]); hl(m.xHeight, c.muted, [2, 4]); hl(m.capHeight, c.muted, [2, 4]);
    vl(0, c.muted, [4, 4]); if (g) vl(g.advance, c.accent, [6, 4]);
    ctx.lineWidth = 1;
    if (V.ref && g) {
      ctx.save(); ctx.globalAlpha = .18; ctx.fillStyle = c.ink; ctx.font = Math.round(m.upm * s) + 'px ' + c.font;
      ctx.textBaseline = 'alphabetic'; ctx.fillText(String.fromCodePoint(V.cp), X(0), Y(0)); ctx.restore();
    }
    // 出力される形
    if (!V.outline) { V.outline = vectorOutline(V.data); V.cl = undefined; }
    if (V.cl === undefined) V.cl = FS.colorLayers({ mode: 'vector', data: V.data });
    if (V.cl) V.cl.forEach(function (Lc) { ctx.save(); ctx.globalAlpha = Lc.alpha; ctx.fillStyle = Lc.color || c.ink; FS.pixel.drawOutline(ctx, Lc.outline, V.ox, V.oy, s); ctx.restore(); });
    else { ctx.save(); ctx.globalAlpha = .88; ctx.fillStyle = c.ink; FS.pixel.drawOutline(ctx, V.outline, V.ox, V.oy, s); ctx.restore(); }
    // パスの中心線
    eachPath(function (p, L) {
      var sel = V.selPaths.indexOf(p) >= 0;
      ctx.beginPath(); tracePath(ctx, p);
      ctx.strokeStyle = sel ? c.accent : c.muted; ctx.globalAlpha = sel ? 1 : (L.locked ? .3 : .75); ctx.lineWidth = sel ? 1.6 : 1; ctx.stroke(); ctx.globalAlpha = 1;
    }, false);
    // ノード・ハンドル（ノードツール）
    var showAll = V.tool === 'node';
    function sq(x, y, filled) {
      ctx.fillStyle = filled ? c.accent : c.panel; ctx.strokeStyle = c.accent; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.rect(x - 4, y - 4, 8, 8); ctx.fill(); ctx.stroke();
    }
    eachPath(function (p) {
      var showH = V.selPaths.indexOf(p) >= 0;
      if (!showAll && !(V.pen === p)) return;
      p.nodes.forEach(function (n) {
        var isSel = V.selNodes.some(function (q) { return q.n === n; });
        if (showH || isSel) {
          ctx.strokeStyle = c.guide; ctx.lineWidth = 1; ctx.beginPath();
          if (n.ix != null) { ctx.moveTo(X(n.x), Y(n.y)); ctx.lineTo(X(n.ix), Y(n.iy)); }
          if (n.ox != null) { ctx.moveTo(X(n.x), Y(n.y)); ctx.lineTo(X(n.ox), Y(n.oy)); }
          ctx.stroke(); ctx.fillStyle = c.guide;
          if (n.ix != null) { ctx.beginPath(); ctx.arc(X(n.ix), Y(n.iy), 3.5, 0, 7); ctx.fill(); }
          if (n.ox != null) { ctx.beginPath(); ctx.arc(X(n.ox), Y(n.oy), 3.5, 0, 7); ctx.fill(); }
        }
        sq(X(n.x), Y(n.y), isSel);
      });
    }, true);
    // ペンのゴム紐
    if (V.pen && V.mp && V.pen.nodes.length) {
      var last = V.pen.nodes[V.pen.nodes.length - 1];
      ctx.strokeStyle = c.accent; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(X(last.x), Y(last.y));
      if (last.ox != null) ctx.bezierCurveTo(X(last.ox), Y(last.oy), X(V.mp[0]), Y(V.mp[1]), X(V.mp[0]), Y(V.mp[1])); else ctx.lineTo(X(V.mp[0]), Y(V.mp[1]));
      ctx.stroke(); ctx.setLineDash([]);
      var f = V.pen.nodes[0];
      if (V.pen.nodes.length >= 2 && Math.hypot(X(f.x) - X(V.mp[0]), Y(f.y) - Y(V.mp[1])) < 9) { ctx.beginPath(); ctx.arc(X(f.x), Y(f.y), 9, 0, 7); ctx.stroke(); }
    }
    // 図形・直線のプレビュー
    if (V.preview) {
      ctx.strokeStyle = c.accent; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]); ctx.beginPath(); tracePath(ctx, V.preview); ctx.stroke(); ctx.setLineDash([]);
    }
    // 選択ツールのバウンディングボックス
    if (V.tool === 'select' && V.selPaths.length) {
      var hs = selHandles();
      if (hs) {
        ctx.strokeStyle = c.accent; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
        ctx.strokeRect(hs.l, hs.t, hs.r - hs.l, hs.b - hs.t); ctx.setLineDash([]);
        ctx.beginPath(); ctx.moveTo((hs.l + hs.r) / 2, hs.t); ctx.lineTo(hs.rot[0], hs.rot[1]); ctx.stroke();
        ctx.fillStyle = c.accent; ctx.beginPath(); ctx.arc(hs.rot[0], hs.rot[1], 5, 0, 7); ctx.fill();
        hs.list.forEach(function (h) { sq(h.x, h.y, false); });
      }
    }
    if (V.marquee) {
      var q = V.marquee; ctx.strokeStyle = c.accent; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
      ctx.strokeRect(Math.min(q[0], q[2]), Math.min(q[1], q[3]), Math.abs(q[2] - q[0]), Math.abs(q[3] - q[1])); ctx.setLineDash([]);
    }
    schedulePreview();
  }
  function selHandles() {
    var bb = selBBox(); if (!bb) return null;
    var l = X(bb.minx), r = X(bb.maxx), t = Y(bb.maxy), b = Y(bb.miny), mx = (l + r) / 2, my = (t + b) / 2;
    var list = [
      { x: l, y: t, hx: -1, hy: 1 }, { x: mx, y: t, hx: 0, hy: 1 }, { x: r, y: t, hx: 1, hy: 1 },
      { x: r, y: my, hx: 1, hy: 0 }, { x: r, y: b, hx: 1, hy: -1 }, { x: mx, y: b, hx: 0, hy: -1 },
      { x: l, y: b, hx: -1, hy: -1 }, { x: l, y: my, hx: -1, hy: 0 }
    ];
    return { l: l, r: r, t: t, b: b, list: list, rot: [mx, t - 26], bb: bb };
  }

  /* ================= ポインター ================= */
  function activeTool(e) { return (V.space || e.button === 1) ? 'hand' : V.tool; }
  function onDown(e) {
    cv.setPointerCapture(e.pointerId);
    V.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
    if (V.pointers.size === 2) { startGesture(); e.preventDefault(); return; }
    if (V.pointers.size > 2 || V.gest) return;
    if (V.cp === null) return;
    e.preventDefault();
    var tool = activeTool(e), sp = toS(e), U = toU(e), i;
    if (tool === 'hand') { V.drag = { kind: 'pan', x: e.clientX, y: e.clientY, ox: V.ox, oy: V.oy }; return; }

    if (tool === 'select') {
      var hs = V.selPaths.length ? selHandles() : null;
      if (hs) {
        if (Math.hypot(sp[0] - hs.rot[0], sp[1] - hs.rot[1]) <= 9) {
          begin(); V.drag = { kind: 'rotate', orig: snapshotNodes(V.selPaths), c: [(hs.bb.minx + hs.bb.maxx) / 2, (hs.bb.miny + hs.bb.maxy) / 2], a0: Math.atan2(U[1] - (hs.bb.miny + hs.bb.maxy) / 2, U[0] - (hs.bb.minx + hs.bb.maxx) / 2), moved: false };
          return;
        }
        for (i = 0; i < hs.list.length; i++) {
          var h = hs.list[i];
          if (Math.hypot(sp[0] - h.x, sp[1] - h.y) <= 8) {
            begin(); V.drag = { kind: 'scale', h: h, bb: hs.bb, orig: snapshotNodes(V.selPaths), moved: false };
            return;
          }
        }
      }
      var hit = hitPath(U, true);
      if (hit) {
        var k = V.selPaths.indexOf(hit);
        if (e.shiftKey) { if (k >= 0) { V.selPaths.splice(k, 1); renderPanel(); draw(); return; } V.selPaths.push(hit); }
        else if (k < 0) V.selPaths = [hit];
        V.selNodes = [];
        var bb = selBBox();
        begin(); V.drag = { kind: 'move', start: U, bb: bb, orig: snapshotNodes(V.selPaths), moved: false };
        renderPanel(); draw();
      } else {
        if (!e.shiftKey) clearSel();
        V.drag = { kind: 'marquee', add: e.shiftKey, base: V.selPaths.slice(), baseN: V.selNodes.slice() };
        V.marquee = [sp[0], sp[1], sp[0], sp[1]]; renderPanel(); draw();
      }
      return;
    }

    if (tool === 'node') {
      var hh = hitHandle(sp);
      if (hh) {
        begin();
        V.drag = { kind: 'handle', h: hh, oppLen: hh.w === 'o'
          ? (hh.n.ix != null ? Math.hypot(hh.n.ix - hh.n.x, hh.n.iy - hh.n.y) : null)
          : (hh.n.ox != null ? Math.hypot(hh.n.ox - hh.n.x, hh.n.oy - hh.n.y) : null), moved: false };
        return;
      }
      var hn = hitNode(sp);
      if (hn) {
        var idx = -1;
        V.selNodes.forEach(function (q, j) { if (q.n === hn.n) idx = j; });
        if (e.shiftKey) { if (idx >= 0) { V.selNodes.splice(idx, 1); renderPanel(); draw(); return; } V.selNodes.push({ p: hn.p, n: hn.n }); }
        else if (idx < 0) V.selNodes = [{ p: hn.p, n: hn.n }];
        if (V.selPaths.indexOf(hn.p) < 0) V.selPaths = e.shiftKey ? V.selPaths.concat([hn.p]) : [hn.p];
        begin();
        V.drag = { kind: 'nodes', start: U, orig: V.selNodes.map(function (q) { return { n: q.n, c: copyNode(q.n) }; }), moved: false };
        renderPanel(); draw(); return;
      }
      /* 選択中のパスの線をタップ → そこに点を追加（コスチュームエディターと同じ。そのままドラッグで動かせる） */
      var hs = e.shiftKey ? null : hitSegment(sp);
      if (hs && V.selPaths.indexOf(hs.p) >= 0) {
        begin();
        var nn = splitSegment(hs.p, hs.i, hs.t);
        V.selNodes = [{ p: hs.p, n: nn }]; V.tapAdded = { n: nn, time: Date.now() };
        V.drag = { kind: 'nodes', start: U, orig: [{ n: nn, c: copyNode(nn) }], moved: false, added: true };
        V.outline = null; renderPanel(); draw(); return;
      }
      var hp = hitPath(U, true);
      if (hp) { V.selPaths = e.shiftKey ? V.selPaths.concat([hp]) : [hp]; V.selNodes = []; renderPanel(); draw(); return; }
      if (!e.shiftKey) clearSel();
      V.drag = { kind: 'nmarquee', add: e.shiftKey, base: V.selNodes.slice() };
      V.marquee = [sp[0], sp[1], sp[0], sp[1]]; renderPanel(); draw();
      return;
    }

    if (tool === 'pen') { penDown(e, sp, U); return; }
    var L = targetLayer(); if (!L) return;
    if (tool === 'line' || tool === 'rect' || tool === 'ellipse' || tool === 'poly') {
      var P0 = snapPt(U);
      V.drag = { kind: 'shape', tool: tool, a: P0 }; clearSel(); begin();
      V.preview = { nodes: [], closed: tool !== 'line' }; draw();
    }
  }

  function onMove(e) {
    var rec = V.pointers.get(e.pointerId);
    if (rec) { rec.x = e.clientX; rec.y = e.clientY; }
    if (V.gest) { doGesture(); return; }
    var d = V.drag, sp = toS(e), U = toU(e);
    V.mp = V.pen ? snapPt(U) : null;
    $('#vInfo').textContent = '(' + Math.round(U[0]) + ', ' + Math.round(U[1]) + ')';
    if (!d) { if (V.pen) draw(); return; }
    if (d.kind === 'pan') { V.ox = d.ox + e.clientX - d.x; V.oy = d.oy + e.clientY - d.y; draw(); return; }
    if (d.kind === 'move') {
      var dx = U[0] - d.start[0], dy = U[1] - d.start[1];
      if (!d.moved && Math.hypot(dx, dy) * V.s < 3) return;
      d.moved = true;
      var bb = d.bb, sd = snapDelta([bb.minx + dx, bb.maxx + dx, (bb.minx + bb.maxx) / 2 + dx], [bb.miny + dy, bb.maxy + dy, (bb.miny + bb.maxy) / 2 + dy], { paths: V.selPaths });
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; sd = [0, 0]; }
      var fx = dx + sd[0], fy = dy + sd[1];
      mapNodes(V.selPaths, d.orig, function (x, y) { return [x + fx, y + fy]; }); V.outline = null; draw();
    } else if (d.kind === 'scale') {
      var h = d.h, bb2 = d.bb, ax, ay, ox0, oy0;
      var cxm = (bb2.minx + bb2.maxx) / 2, cym = (bb2.miny + bb2.maxy) / 2;
      ax = e.altKey ? cxm : (h.hx < 0 ? bb2.maxx : h.hx > 0 ? bb2.minx : bb2.minx);
      ay = e.altKey ? cym : (h.hy < 0 ? bb2.maxy : h.hy > 0 ? bb2.miny : bb2.miny);
      ox0 = h.hx < 0 ? bb2.minx : h.hx > 0 ? bb2.maxx : null; oy0 = h.hy < 0 ? bb2.miny : h.hy > 0 ? bb2.maxy : null;
      var sx = 1, sy = 1;
      if (ox0 !== null && Math.abs(ox0 - ax) > 1e-6) sx = (U[0] - ax) / (ox0 - ax);
      if (oy0 !== null && Math.abs(oy0 - ay) > 1e-6) sy = (U[1] - ay) / (oy0 - ay);
      if (e.shiftKey && ox0 !== null && oy0 !== null) { var u = Math.max(Math.abs(sx), Math.abs(sy)); sx = Math.sign(sx || 1) * u; sy = Math.sign(sy || 1) * u; }
      d.moved = true;
      mapNodes(V.selPaths, d.orig, function (x, y) { return [ax + (x - ax) * sx, ay + (y - ay) * sy]; }); V.outline = null; draw();
    } else if (d.kind === 'rotate') {
      var ang = Math.atan2(U[1] - d.c[1], U[0] - d.c[0]) - d.a0;
      if (e.shiftKey) ang = Math.round(ang / (Math.PI / 12)) * (Math.PI / 12);
      var co = Math.cos(ang), si = Math.sin(ang); d.moved = true;
      mapNodes(V.selPaths, d.orig, function (x, y) { var rx = x - d.c[0], ry = y - d.c[1]; return [d.c[0] + rx * co - ry * si, d.c[1] + rx * si + ry * co]; });
      V.outline = null; draw();
    } else if (d.kind === 'nodes') {
      var ddx = U[0] - d.start[0], ddy = U[1] - d.start[1];
      if (!d.moved && Math.hypot(ddx, ddy) * V.s < 3) return;
      d.moved = true;
      var first = d.orig[0].c, sd2 = e.shiftKey ? [0, 0] : snapDelta([first.x + ddx], [first.y + ddy], { nodes: d.orig.map(function (o) { return o.n; }) });
      if (e.shiftKey) { if (Math.abs(ddx) > Math.abs(ddy)) ddy = 0; else ddx = 0; }
      var mx = ddx + sd2[0], my = ddy + sd2[1];
      d.orig.forEach(function (o) {
        var n = o.n, c0 = o.c; n.x = c0.x + mx; n.y = c0.y + my;
        if (c0.ix != null) { n.ix = c0.ix + mx; n.iy = c0.iy + my; } if (c0.ox != null) { n.ox = c0.ox + mx; n.oy = c0.oy + my; }
      });
      V.outline = null; draw();
    } else if (d.kind === 'handle') {
      var n = d.h.n, w = d.h.w; d.moved = true;
      var hx = U[0], hy = U[1];
      if (w === 'o') { n.ox = hx; n.oy = hy; } else { n.ix = hx; n.iy = hy; }
      if (e.altKey) n.t = 'c';
      else if (n.t === 's') {
        var L = Math.hypot(hx - n.x, hy - n.y) || 1, ln = d.oppLen != null ? d.oppLen : L;
        var ux = (n.x - hx) / L, uy = (n.y - hy) / L;
        if (w === 'o') { n.ix = n.x + ux * ln; n.iy = n.y + uy * ln; } else { n.ox = n.x + ux * ln; n.oy = n.y + uy * ln; }
      }
      V.outline = null; draw();
    } else if (d.kind === 'penNode') {
      var nd = d.node;
      if (Math.hypot(sp[0] - d.sp[0], sp[1] - d.sp[1]) > 3) {
        nd.ox = U[0]; nd.oy = U[1]; nd.ix = 2 * nd.x - U[0]; nd.iy = 2 * nd.y - U[1]; nd.t = 's';
      }
      V.outline = null; draw();
    } else if (d.kind === 'shape') {
      var P1 = e.shiftKey && d.tool === 'line' ? snapPt(U) : snapPt(U);
      if (d.tool === 'line') {
        if (e.shiftKey) { var ax2 = Math.abs(P1[0] - d.a[0]), ay2 = Math.abs(P1[1] - d.a[1]); if (ax2 > ay2 * 2) P1[1] = d.a[1]; else if (ay2 > ax2 * 2) P1[0] = d.a[0]; }
        V.preview = { nodes: [mkNode(d.a[0], d.a[1]), mkNode(P1[0], P1[1])], closed: false };
      } else V.preview = { nodes: shapeNodes(d.tool, d.a, P1, e.shiftKey), closed: true };
      d.b = P1; draw();
    } else if (d.kind === 'marquee' || d.kind === 'nmarquee') {
      V.marquee[2] = sp[0]; V.marquee[3] = sp[1]; draw();
    }
  }

  function onUp(e) {
    V.pointers.delete(e.pointerId);
    try { cv.releasePointerCapture(e.pointerId); } catch (x) { /* 無視 */ }
    if (V.gest) { if (V.pointers.size < 2) V.gest = null; return; }
    var d = V.drag; if (!d) return;
    V.drag = null;
    if (d.kind === 'pan') return;
    if (d.kind === 'move' || d.kind === 'scale' || d.kind === 'rotate' || d.kind === 'nodes' || d.kind === 'handle') {
      if (d.moved || d.added) endOp(true); else endOp(false); // 点を追加しただけでも変更として残す
      return;
    }
    if (d.kind === 'penNode') { draw(); return; }
    if (d.kind === 'shape') {
      var L = targetLayer(), pv = V.preview; V.preview = null;
      if (!L || !pv || !d.b || (Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]) * V.s < 4)) { endOp(false); draw(); return; }
      var p = d.tool === 'line'
        ? mkPath(pv.nodes, false, { fill: false, stroke: Math.max(V.newStroke, Math.round(metrics().upm / 15)) })
        : mkPath(pv.nodes, true);
      L.paths.push(p); V.selPaths = [p]; V.selNodes = []; endOp(true); return;
    }
    if (d.kind === 'marquee' || d.kind === 'nmarquee') {
      var q = V.marquee; V.marquee = null;
      var x0 = Math.min(q[0], q[2]), x1 = Math.max(q[0], q[2]), y0 = Math.min(q[1], q[3]), y1 = Math.max(q[1], q[3]);
      if (x1 - x0 > 3 || y1 - y0 > 3) {
        if (d.kind === 'marquee') {
          var got = d.add ? d.base.slice() : [];
          eachPath(function (p) {
            var bb = pathBBox(p); if (!bb) return;
            if (X(bb.maxx) >= x0 && X(bb.minx) <= x1 && Y(bb.miny) >= y0 && Y(bb.maxy) <= y1 && got.indexOf(p) < 0) got.push(p);
          }, true);
          V.selPaths = got;
        } else {
          var gotN = d.add ? d.base.slice() : [], gp = d.add ? V.selPaths.slice() : [];
          eachPath(function (p) {
            p.nodes.forEach(function (n) {
              var sx = X(n.x), sy = Y(n.y);
              if (sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1 && !gotN.some(function (z) { return z.n === n; })) {
                gotN.push({ p: p, n: n }); if (gp.indexOf(p) < 0) gp.push(p);
              }
            });
          }, true);
          V.selNodes = gotN; V.selPaths = gp;
        }
      }
      renderPanel(); updateBtns(); draw();
    }
  }

  /* ---- ペン ---- */
  function penDown(e, sp, U) {
    var cur = V.pen, P0 = snapPt(U);
    if (cur) {
      var f = cur.nodes[0];
      if (cur.nodes.length >= 2 && Math.hypot(X(f.x) - sp[0], Y(f.y) - sp[1]) < 9) { cur.closed = true; finishPen(); return; }
    } else {
      var L = targetLayer(); if (!L) return;
      begin(); cur = mkPath([], false); L.paths.push(cur); V.pen = cur; clearSel();
    }
    var nd = mkNode(P0[0], P0[1]); cur.nodes.push(nd);
    V.drag = { kind: 'penNode', node: nd, sp: sp };
    draw();
  }
  function finishPen() {
    var p = V.pen; if (!p) return;
    V.pen = null; V.drag = null;
    if (p.nodes.length < 2) {
      var L = layerOf(p); if (L) L.paths.splice(L.paths.indexOf(p), 1);
      endOp(false); V.outline = null; draw(); return;
    }
    V.selPaths = [p]; V.selNodes = []; endOp(true);
  }

  /* ---- 二本指（タッチ）でズーム・移動 ---- */
  function startGesture() {
    if (V.opOpen) abortOp();
    V.drag = null; V.marquee = null; V.preview = null;
    var pts = Array.from(V.pointers.values());
    V.gest = { cx: (pts[0].x + pts[1].x) / 2, cy: (pts[0].y + pts[1].y) / 2, d: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1, s: V.s, ox: V.ox, oy: V.oy };
  }
  function doGesture() {
    var pts = Array.from(V.pointers.values()); if (pts.length < 2) return;
    var g = V.gest, r = cv.getBoundingClientRect();
    var cx = (pts[0].x + pts[1].x) / 2, cy = (pts[0].y + pts[1].y) / 2, d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
    var ns = Math.max(0.03, Math.min(8, g.s * d / g.d));
    var wx = (g.cx - r.left - g.ox) / g.s, wy = (g.oy - (g.cy - r.top)) / g.s;
    V.s = ns; V.ox = cx - r.left - wx * ns; V.oy = cy - r.top + wy * ns; updateZoomLabel(); draw();
  }

  /* ================= ズーム・ビュー ================= */
  function updateZoomLabel() { var z = $('#vZoom'); if (z) z.textContent = Math.round(V.s / 0.3 * 100) + '%'; }
  function zoomAt(f, cx, cy) {
    var ns = Math.max(0.03, Math.min(8, V.s * f)); f = ns / V.s;
    if (cx === undefined) { cx = V.w / 2; cy = V.h / 2; }
    V.ox = cx - (cx - V.ox) * f; V.oy = cy - (cy - V.oy) * f; V.s = ns; updateZoomLabel(); draw();
  }
  function fit() {
    var m = metrics(), g = glyph(), adv = Math.max(g ? g.advance : 600, 300);
    var x0 = -adv * 0.15, x1 = adv * 1.15, y0 = m.descender - m.upm * 0.08, y1 = m.ascender + m.upm * 0.08;
    V.s = Math.max(0.03, Math.min(8, Math.min(V.w / (x1 - x0), V.h / (y1 - y0))));
    V.ox = (V.w - (x1 - x0) * V.s) / 2 - x0 * V.s; V.oy = (V.h - (y1 - y0) * V.s) / 2 + y1 * V.s;
    updateZoomLabel(); draw();
  }

  /* ================= UI ================= */
  function setTool(t) {
    if (V.tool === 'pen' && t !== 'pen') finishPen();
    V.tool = t; V.preview = null; V.marquee = null;
    root.querySelectorAll('[data-tool]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.tool === t)); });
    cv.style.cursor = t === 'hand' ? 'grab' : (t === 'select' || t === 'node') ? 'default' : 'crosshair';
    $('#vOptRadius').hidden = t !== 'rect'; $('#vOptSides').hidden = t !== 'poly';
    $('#vNodeOps').hidden = t !== 'node';
    draw();
  }
  function updateBtns() {
    if (!built) return;
    $('[data-a=undo]').disabled = !V.undo.length; $('[data-a=redo]').disabled = !V.redo.length;
    $('[data-a=paste]').disabled = !clipP;
    var sp = V.selPaths.length > 0, sn = V.selNodes.length > 0;
    ['cut', 'delete', 'dup', 'front', 'up', 'down', 'back', 'close', 'reverse', 'fliph', 'flipv'].forEach(function (a) { var b = $('[data-a=' + a + ']'); if (b) b.disabled = !sp; });
    ['nadd', 'ndel', 'nsmooth', 'ncorner', 'nsplit', 'njoin'].forEach(function (a) { var b = $('[data-a=' + a + ']'); if (b) b.disabled = !sn; });
  }

  function renderPanel() {
    if (!built) return;
    var g = glyph(), el = $('#vPanelBody'); if (!g || !V.data) { el.innerHTML = ''; return; }
    $('#vTitle').textContent = FS.Custom ? FS.Custom.title(A.project(), V.cp) : String.fromCodePoint(V.cp) + '　U+' + hex(V.cp);
    var h = '<h3>レイヤー</h3><div class="lays">';
    layers().slice().reverse().forEach(function (L) {
      h += '<div class="lay' + (L.id === V.data.active ? ' act' : '') + '" data-l="' + L.id + '">' +
        '<input type="checkbox" data-la="vis" title="表示" aria-label="表示"' + (L.visible ? ' checked' : '') + '>' +
        '<input type="checkbox" data-la="lock" title="ロック" aria-label="ロック"' + (L.locked ? ' checked' : '') + '>' +
        '<input type="checkbox" data-la="usecolor" title="色を付ける（カラー絵文字用）" aria-label="色を付ける"' + (L.color ? ' checked' : '') + '>' +
        '<input type="color" data-la="color" class="lcol" value="' + (L.color || '#888888') + '"' + (L.color ? '' : ' disabled') + ' aria-label="レイヤーの色">' +
        '<input type="text" data-la="name" value="' + FS.esc(L.name) + '" aria-label="レイヤー名">' +
        '<span class="cnt">' + L.paths.length + '</span></div>';
    });
    h += '</div><div class="row"><button data-lact="add">追加</button><button data-lact="del">削除</button><button data-lact="up">上へ</button><button data-lact="down">下へ</button></div>' +
      '<p class="help">1つ目の☑＝表示、2つ目＝ロック、3つ目＝色を付ける（カラー絵文字）。色付きのレイヤーが1つでもあると、書き出しでカラーフォントになります（色に対応しないソフトでは単色で表示）。非表示のレイヤーは書き出しに含まれません。</p>';
    var p = V.selPaths[0];
    h += '<h3>パスの設定</h3>';
    if (p) {
      h += '<label class="chk"><input type="checkbox" data-pf="fill"' + (p.fill ? ' checked' : '') + '> 塗りつぶす</label>' +
        '<label class="chk"><input type="checkbox" data-pf="hole"' + (p.hole ? ' checked' : '') + '> 穴（抜き）にする</label>' +
        '<label class="chk"><input type="checkbox" data-pf="closed"' + (p.closed ? ' checked' : '') + '> 閉じたパス</label>' +
        '<div class="fld"><label><span>線幅（units）</span><input type="number" min="0" step="1" data-pf="stroke" value="' + p.stroke + '"></label>' +
        '<label><span>線端</span><select data-pf="cap">' + [['round', '丸'], ['butt', '平'], ['square', '四角']].map(function (o) { return '<option value="' + o[0] + '"' + (p.cap === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
        '<label><span>角</span><select data-pf="join">' + [['round', '丸'], ['miter', '尖り'], ['bevel', '面取り']].map(function (o) { return '<option value="' + o[0] + '"' + (p.join === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label></div>' +
        '<p class="help">' + V.selPaths.length + '個のパスを選択中。変更はすべてのパスに適用されます。</p>';
      var bb = selBBox();
      if (bb) {
        h += '<h3>変形</h3><div class="fld">' +
          '<label><span>X</span><input type="number" data-xf="x" value="' + Math.round(bb.minx * 10) / 10 + '"></label>' +
          '<label><span>Y</span><input type="number" data-xf="y" value="' + Math.round(bb.miny * 10) / 10 + '"></label>' +
          '<label><span>幅</span><input type="number" data-xf="w" value="' + Math.round((bb.maxx - bb.minx) * 10) / 10 + '"></label>' +
          '<label><span>高さ</span><input type="number" data-xf="h" value="' + Math.round((bb.maxy - bb.miny) * 10) / 10 + '"></label></div>' +
          '<div class="fld"><label><span>回転（度）</span><input type="number" id="vAngle" value="15"></label><button data-xact="rot">回転する</button></div>';
      }
    } else h += '<p class="help">パスを選ぶと、塗り・線・変形を設定できます。</p>';
    h += '<h3>グリフ</h3><div class="fld"><label><span>文字幅（units）</span><input type="number" step="1" data-gf="advance" value="' + g.advance + '"></label>' +
      '<label><span>編集状態</span><select data-gf="status">' + [['empty', '未着手'], ['wip', '編集中'], ['done', '完成']].map(function (s) { return '<option value="' + s[0] + '"' + (g.status === s[0] ? ' selected' : '') + '>' + s[1] + '</option>'; }).join('') + '</select></label></div>' +
      '<p class="help">左サイドベアリング ' + g.lsb + ' ／ 右サイドベアリング ' + g.rsb + '（形に合わせて自動計算）</p>';
    el.innerHTML = h;
  }
  function schedulePreview() { if (pvRaf) return; pvRaf = requestAnimationFrame(function () { pvRaf = 0; paintPreview(); }); }
  function paintPreview() {
    if (!built || V.cp === null || !V.outline) return;
    var m = metrics(), g = glyph(), c = colors(); if (!g) return;
    var em = (m.ascender - m.descender) || 1;
    [24, 48, 96].forEach(function (size, i) {
      var cvp = $('#vPv' + i), dpr = window.devicePixelRatio || 1, s = size / em;
      var W = Math.max(size, Math.ceil(g.advance * s)) + 8, H = size + 8;
      cvp.style.width = W + 'px'; cvp.style.height = H + 'px'; cvp.width = Math.round(W * dpr); cvp.height = Math.round(H * dpr);
      var x = cvp.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
      var oy = 4 + m.ascender * s;
      x.strokeStyle = c.line; x.strokeRect(4.5, 4.5, g.advance * s, size);
      x.strokeStyle = c.guide; x.beginPath(); x.moveTo(0, Math.round(oy) + .5); x.lineTo(W, Math.round(oy) + .5); x.stroke();
      x.fillStyle = c.ink; FS.pixel.drawOutline(x, V.outline, 4, oy, s);
    });
  }

  function build() {
    root = document.getElementById('v-vector');
    var tools = TOOLS.map(function (t) { return '<button data-tool="' + t[0] + '" title="' + t[1] + '（' + t[2] + '）" aria-pressed="false">' + t[1] + '</button>'; }).join('');
    root.innerHTML =
      '<div class="ed"><div class="edbar">' +
      '<div class="grp"><button data-a="back">← 一覧へ</button><button data-a="prev" title="前のグリフ（PageUp）">‹</button><b id="vTitle" class="edtitle"></b><button data-a="next" title="次のグリフ（PageDown）">›</button></div>' +
      '<div class="grp">' + tools + '</div>' +
      '<div class="grp"><label class="chk" title="新しく描くパスを塗りつぶす"><input type="checkbox" id="vNewFill" checked> 塗り</label>' +
      '<label class="chk">線幅 <input type="number" id="vNewStroke" min="0" value="0" style="width:68px"></label>' +
      '<label class="chk" id="vOptRadius" hidden>角丸 <input type="number" id="vRadius" min="0" value="0" style="width:68px"></label>' +
      '<label class="chk" id="vOptSides" hidden>辺 <input type="number" id="vSides" min="3" max="32" value="5" style="width:56px"></label></div>' +
      '<div class="grp"><button data-a="undo" title="元に戻す（Ctrl+Z）">元に戻す</button><button data-a="redo" title="やり直し（Ctrl+Y）">やり直し</button></div>' +
      '<div class="grp"><button data-a="cut">切り取り</button><button data-a="copy" title="選択がなければグリフ全体をコピー">コピー</button><button data-a="paste">貼り付け</button><button data-a="dup" title="複製（Ctrl+D）">複製</button><button data-a="delete" title="削除（Delete）">削除</button></div>' +
      '<div class="grp"><button data-a="front">最前面</button><button data-a="up">前へ</button><button data-a="down">後ろへ</button><button data-a="back">最背面</button>' +
      '<button data-a="close" title="閉じる／開く">開閉</button><button data-a="reverse" title="パスの向きを反転">向き反転</button><button data-a="fliph">左右反転</button><button data-a="flipv">上下反転</button></div>' +
      '<div class="grp" id="vNodeOps" hidden><button data-a="nadd">ノード追加</button><button data-a="ndel">ノード削除</button><button data-a="nsmooth">スムーズ化</button><button data-a="ncorner">コーナー化</button><button data-a="nsplit" title="選んだノードでパスを切り離す">分割</button><button data-a="njoin" title="端のノード2つを選んで連結">結合</button></div>' +
      '<div class="grp"><button data-a="zoomout">−</button><span id="vZoom" class="zoomv"></span><button data-a="zoomin">＋</button><button data-a="fit">合わせる</button>' +
      '<button data-a="grid" aria-pressed="true">グリッド</button><button data-a="snap" aria-pressed="true" title="グリッド・ガイド・ノードに吸着">スナップ</button>' +
      '<label class="chk">間隔 <input type="number" id="vStep" min="1" value="25" style="width:62px"></label>' +
      '<button data-a="ref" aria-pressed="false">参考文字</button></div>' +
      '<span id="vInfo" class="edinfo"></span></div>' +
      '<div class="edmain"><div class="vwrap" id="vWrap"><canvas id="vCv"></canvas></div>' +
      '<aside class="edpanel"><div id="vPanelBody"></div><h3>実寸プレビュー</h3><div class="pvs"><canvas id="vPv0"></canvas><canvas id="vPv1"></canvas><canvas id="vPv2"></canvas></div>' +
      '<p class="help">ペン: クリックで角、ドラッグで曲線。最初の点をクリックで閉じ、Enter/ダブルクリックで開いたまま確定。ノードツール: 選択中のパスの線をタップで点を追加（そのままドラッグで移動）。ダブルクリックでも追加できます。点のダブルクリックでスムーズ↔コーナー切替、Altでハンドルを独立。Spaceを押しながらドラッグで移動、Ctrl+ホイール（ピンチ）でズーム、二本指でも移動・ズーム。Shiftで直線・正方形・角度固定。</p></aside></div></div>' +
      '<div id="vEmpty" class="noproj" hidden>グリフ一覧で文字を選び、「ベクターで編集」を押してください。</div>';
    cv = $('#vCv'); ctx = cv.getContext('2d'); wrap = $('#vWrap');
    cv.style.touchAction = 'none';
    cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp); cv.addEventListener('pointercancel', onUp);
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    cv.addEventListener('dblclick', onDbl);
    wrap.addEventListener('wheel', function (e) {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) { var r = cv.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top); }
      else { V.ox -= e.shiftKey ? e.deltaY : e.deltaX; V.oy -= e.shiftKey ? 0 : e.deltaY; draw(); }
    }, { passive: false });
    root.addEventListener('click', onClick);
    $('#vNewFill').addEventListener('change', function (e) { V.newFill = e.target.checked; });
    $('#vNewStroke').addEventListener('change', function (e) { V.newStroke = Math.max(0, +e.target.value || 0); });
    $('#vRadius').addEventListener('change', function (e) { V.radius = Math.max(0, +e.target.value || 0); });
    $('#vSides').addEventListener('change', function (e) { V.sides = Math.max(3, Math.min(32, +e.target.value || 5)); });
    $('#vStep').addEventListener('change', function (e) { V.step = Math.max(1, +e.target.value || 25); draw(); });
    var pb = $('#vPanelBody');
    pb.addEventListener('change', onPanelChange); pb.addEventListener('click', onPanelClick);
    pb.addEventListener('focusin', function (e) { var l = e.target.closest('.lay'); if (l && l.dataset.l !== V.data.active && e.target.dataset.la === 'name') { V.data.active = l.dataset.l; pb.querySelectorAll('.lay').forEach(function (r) { r.classList.toggle('act', r === l); }); } });
    if (window.ResizeObserver) new ResizeObserver(resizeCanvas).observe(wrap);
    new MutationObserver(function () { C = null; draw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    document.addEventListener('keydown', onKey);
    document.addEventListener('keyup', function (e) { if (e.code === 'Space') V.space = false; });
    built = true;
  }

  function onDbl(e) {
    if (V.cp === null) return;
    var sp = toS(e);
    if (V.tool === 'pen' && V.pen) {
      var nds = V.pen.nodes;
      if (nds.length >= 3 && Math.hypot(nds[nds.length - 1].x - nds[nds.length - 2].x, nds[nds.length - 1].y - nds[nds.length - 2].y) < 2 / V.s) nds.pop();
      finishPen(); return;
    }
    if (V.tool !== 'node') return;
    var hn = hitNode(sp);
    // ダブルタップの1回目で追加した点は、そのまま残す（角/滑らかを切り替えない）
    if (hn && V.tapAdded && V.tapAdded.n === hn.n && Date.now() - V.tapAdded.time < 700) return;
    if (hn) {
      mutate(function () {
        var smooth = hn.n.t === 's' && (hn.n.ix != null || hn.n.ox != null);
        if (smooth) { hn.n.ix = hn.n.iy = hn.n.ox = hn.n.oy = null; hn.n.t = 'c'; } else makeSmooth(hn.p, hn.p.nodes.indexOf(hn.n));
        V.selNodes = [{ p: hn.p, n: hn.n }]; V.selPaths = [hn.p];
      });
      return;
    }
    var hs = hitSegment(sp);
    if (hs) mutate(function () { var nn = splitSegment(hs.p, hs.i, hs.t); V.selNodes = [{ p: hs.p, n: nn }]; V.selPaths = [hs.p]; });
  }

  function step(dir) {
    var list = A.registered(), i = list.indexOf(V.cp);
    if (i < 0 || !list.length) return;
    var n = list[Math.max(0, Math.min(list.length - 1, i + dir))];
    if (n !== V.cp) open(n);
  }

  function onClick(e) {
    var t = e.target.closest('[data-tool]');
    if (t) { setTool(t.dataset.tool); return; }
    var b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
    var a = b.dataset.a;
    if (a === 'back') A.switchView('glyphs');
    else if (a === 'prev') step(-1); else if (a === 'next') step(1);
    else if (a === 'undo') undo(); else if (a === 'redo') redo();
    else if (a === 'cut') opCopy(true); else if (a === 'copy') opCopy(false); else if (a === 'paste') opPaste(false);
    else if (a === 'dup') opPaste(true); else if (a === 'delete') opDeletePaths();
    else if (a === 'front' || a === 'up' || a === 'down') opOrder(a);
    else if (a === 'back') opOrder('back');
    else if (a === 'close') opToggleClosed(); else if (a === 'reverse') opReverse();
    else if (a === 'fliph' || a === 'flipv') {
      var bb = selBBox(); if (!bb) return; var cx = (bb.minx + bb.maxx) / 2, cy = (bb.miny + bb.maxy) / 2;
      mutate(function () {
        mapNodes(V.selPaths, snapshotNodes(V.selPaths), a === 'fliph' ? function (x, y) { return [2 * cx - x, y]; } : function (x, y) { return [x, 2 * cy - y]; });
        V.selPaths.forEach(function (p) { p.nodes = reverseNodes(p.nodes); }); // 反転で向きが変わるため戻す
      });
    }
    else if (a === 'nadd') opNodeAdd(); else if (a === 'ndel') opNodeDelete();
    else if (a === 'nsmooth') opSmooth(true); else if (a === 'ncorner') opSmooth(false);
    else if (a === 'nsplit') opSplit(); else if (a === 'njoin') opJoin();
    else if (a === 'zoomin') zoomAt(1.25); else if (a === 'zoomout') zoomAt(1 / 1.25); else if (a === 'fit') fit();
    else if (a === 'grid') { V.grid = !V.grid; b.setAttribute('aria-pressed', String(V.grid)); draw(); }
    else if (a === 'snap') { V.snap = !V.snap; b.setAttribute('aria-pressed', String(V.snap)); }
    else if (a === 'ref') { V.ref = !V.ref; b.setAttribute('aria-pressed', String(V.ref)); draw(); }
  }

  function onPanelClick(e) {
    var lb = e.target.closest('[data-lact]'), xb = e.target.closest('[data-xact]'), row = e.target.closest('.lay');
    if (row && !lb && e.target.tagName !== 'INPUT') { V.data.active = row.dataset.l; renderPanel(); return; }
    if (lb) {
      var act = lb.dataset.lact, L = layers(), cur = activeLayer(), i = L.indexOf(cur);
      if (act === 'add') mutate(function () { var n = { id: newId('l'), name: 'レイヤー' + (L.length + 1), visible: true, locked: false, paths: [] }; L.splice(i + 1, 0, n); V.data.active = n.id; });
      else if (act === 'del') {
        if (L.length <= 1) { A.toast('最後のレイヤーは削除できません', true); return; }
        A.ask('レイヤーを削除', '「' + cur.name + '」とその中の ' + cur.paths.length + ' 個のパスを削除します（元に戻せます）。', '削除', true).then(function (ok) {
          if (!ok) return;
          mutate(function () { L.splice(i, 1); V.data.active = L[Math.max(0, i - 1)].id; clearSel(); });
        });
      }
      else if (act === 'up') { if (i < L.length - 1) mutate(function () { L.splice(i, 1); L.splice(i + 1, 0, cur); }); }
      else if (act === 'down') { if (i > 0) mutate(function () { L.splice(i, 1); L.splice(i - 1, 0, cur); }); }
      return;
    }
    if (xb && xb.dataset.xact === 'rot') {
      var deg = Number($('#vAngle').value); if (!isFinite(deg)) return;
      var bb = selBBox(); if (!bb) return;
      var c0 = [(bb.minx + bb.maxx) / 2, (bb.miny + bb.maxy) / 2], r = deg * Math.PI / 180, co = Math.cos(r), si = Math.sin(r);
      transformSel(function (x, y) { var dx = x - c0[0], dy = y - c0[1]; return [c0[0] + dx * co - dy * si, c0[1] + dx * si + dy * co]; });
    }
  }

  function onPanelChange(e) {
    var t = e.target, g = glyph(); if (!g) return;
    if (t.dataset.la) {
      var row = t.closest('.lay'), L = null; layers().forEach(function (q) { if (q.id === row.dataset.l) L = q; });
      if (!L) return;
      mutate(function () {
        if (t.dataset.la === 'vis') L.visible = t.checked; else if (t.dataset.la === 'lock') L.locked = t.checked;
        else if (t.dataset.la === 'name') L.name = t.value.trim() || L.name;
        else if (t.dataset.la === 'usecolor') { if (t.checked) L.color = L.color || '#e53935'; else delete L.color; }
        else if (t.dataset.la === 'color') L.color = /^#[0-9a-fA-F]{6}$/.test(t.value) ? t.value.toLowerCase() : L.color;
      });
      return;
    }
    if (t.dataset.pf) {
      var k = t.dataset.pf, val = t.type === 'checkbox' ? t.checked : t.value;
      if (k === 'stroke') { val = Math.max(0, Math.round(Number(val)) || 0); }
      mutate(function () { V.selPaths.forEach(function (p) { p[k] = val; }); });
      return;
    }
    if (t.dataset.xf) {
      var bb = selBBox(); if (!bb) return;
      var v = Number(t.value); if (!isFinite(v)) { renderPanel(); return; }
      var f = t.dataset.xf, w = bb.maxx - bb.minx, h = bb.maxy - bb.miny;
      if ((f === 'w' || f === 'h') && v <= 0) { A.toast('幅・高さは0より大きくしてください', true); renderPanel(); return; }
      var sx = f === 'w' && w > 0 ? v / w : 1, sy = f === 'h' && h > 0 ? v / h : 1, mx = f === 'x' ? v - bb.minx : 0, my = f === 'y' ? v - bb.miny : 0;
      transformSel(function (x, y) { return [bb.minx + (x - bb.minx) * sx + mx, bb.miny + (y - bb.miny) * sy + my]; });
      return;
    }
    if (t.dataset.gf) {
      if (t.dataset.gf === 'status') g.status = t.value;
      else {
        var a = Math.round(Number(t.value));
        if (t.value === '' || !isFinite(a) || a < 0 || a > 100000) { A.toast('文字幅は0以上の数値で入力してください', true); renderPanel(); return; }
        g.advance = a;
      }
      sync(); renderPanel(); draw();
    }
  }

  function onKey(e) {
    if (A.view() !== 'vector' || V.cp === null || document.getElementById('dlg').open) return;
    var tg = e.target; if (tg && (tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT' || (tg.tagName === 'INPUT' && tg.type !== 'checkbox'))) return;
    var mod = e.ctrlKey || e.metaKey, k = e.key, kl = k.length === 1 ? k.toLowerCase() : k;
    if (mod && kl === 's') return;
    if (mod) {
      if (kl === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
      else if (kl === 'y') { e.preventDefault(); redo(); }
      else if (kl === 'c') { e.preventDefault(); opCopy(false); }
      else if (kl === 'x') { e.preventDefault(); opCopy(true); }
      else if (kl === 'v') { e.preventDefault(); opPaste(false); }
      else if (kl === 'd') { e.preventDefault(); opPaste(true); }
      else if (kl === 'a') { e.preventDefault(); V.selPaths = []; eachPath(function (p) { V.selPaths.push(p); }, true); V.selNodes = []; renderPanel(); updateBtns(); draw(); }
      return;
    }
    if (e.code === 'Space') { e.preventDefault(); V.space = true; return; }
    var arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    if (arrows[k]) { e.preventDefault(); var st = e.shiftKey ? V.step : 1; nudge(arrows[k][0] * st, arrows[k][1] * st); return; }
    if (k === 'Delete' || k === 'Backspace') {
      e.preventDefault();
      if (V.pen) { V.pen.nodes.pop(); if (V.pen.nodes.length === 0) finishPen(); else draw(); }
      else if (V.tool === 'node' && V.selNodes.length) opNodeDelete(); else opDeletePaths();
    }
    else if (k === 'Escape') { if (V.pen) finishPen(); else { clearSel(); renderPanel(); updateBtns(); draw(); } }
    else if (k === 'Enter') { finishPen(); }
    else if (k === 'PageUp') { e.preventDefault(); step(-1); } else if (k === 'PageDown') { e.preventDefault(); step(1); }
    else if (k === '+' || k === '=') zoomAt(1.25); else if (k === '-') zoomAt(1 / 1.25); else if (k === '0') fit();
    else {
      var map = { v: 'select', a: 'node', p: 'pen', l: 'line', r: 'rect', o: 'ellipse', n: 'poly', h: 'hand' };
      if (map[kl] && k === kl) setTool(map[kl]);
    }
  }

  /* ================= 公開API ================= */
  function loadGlyph(cp) {
    var g = A.project().glyphs[cp];
    V.cp = cp; clearSel(); V.pen = null; V.drag = null; V.preview = null; V.marquee = null; V.opOpen = false; V.outline = null;
    if (g.mode === 'vector' && g.data && Array.isArray(g.data.layers) && g.data.layers.length) {
      V.data = clone(g.data); if (!V.data.nextId) V.data.nextId = 1000;
      V.data.layers.forEach(function (L) { L.paths.forEach(function (p) { p.cap = p.cap || 'round'; p.join = p.join || 'round'; p.nodes = p.nodes.map(copyNode); }); });
      if (!V.data.active) V.data.active = V.data.layers[0].id;
    } else {
      hist.delete(cp);
      V.data = { layers: [{ id: 'l1', name: 'レイヤー1', visible: true, locked: false, paths: [] }], active: 'l1', nextId: 2 };
    }
    var h = hist.get(cp); if (!h) { h = { undo: [], redo: [] }; hist.set(cp, h); }
    V.undo = h.undo; V.redo = h.redo;
  }
  function open(cp) {
    var P = A.project(); if (!P) return;
    if (!P.glyphs[cp]) A.register(cp);
    var g = P.glyphs[cp]; if (!g) return;
    function go() {
      if (built && V.cp !== null) finishPen();
      loadGlyph(cp); A.select(cp); A.kind('vector');
      if (A.view() !== 'vector') A.switchView('vector'); else show(true);
    }
    if (g.mode === 'pixel') {
      A.ask('ベクターに変換', 'このグリフはピクセルで作られています。ベクターで編集すると、ピクセルの輪郭がパスに変換されます（ピクセル編集用のデータは失われます）。続けますか？', '変換して編集').then(function (ok) {
        if (!ok) return;
        var cl0 = FS.colorLayers(g), d = cl0 ? dataFromColorLayers(cl0) : dataFromOutline(g.outline || []); g.mode = 'vector'; g.data = d; hist.delete(cp); go();
      });
    } else if (g.mode && g.mode !== 'vector') {
      A.ask('編集方式の変更', 'このグリフは別の方式で作られています。ベクターで描き直すと、今の輪郭は置き換わります。続けますか？', '置き換える', true).then(function (ok) {
        if (!ok) return; g.mode = null; g.data = null; g.outline = []; go();
      });
    } else go();
  }
  function show(refit) {
    if (!built) build();
    var P = A.project();
    if (V.cp !== null) { var g0 = P && P.glyphs[V.cp]; if (!g0 || g0.mode !== 'vector') V.cp = null; }
    if (V.cp === null) {
      var d = A.pickDefault();
      if (d !== null && P.glyphs[d].mode !== 'pixel') { loadGlyph(d); }
      else if (d !== null) { $('#vEmpty').textContent = 'このグリフはピクセルで作られています。グリフ一覧で「ベクターで編集」を押すと変換できます。'; }
    }
    var has = V.cp !== null;
    root.querySelector('.ed').hidden = !has; $('#vEmpty').hidden = has;
    if (!has) return;
    $('#vNewFill').checked = V.newFill; $('#vNewStroke').value = V.newStroke; $('#vRadius').value = V.radius; $('#vSides').value = V.sides; $('#vStep').value = V.step;
    setTool(V.tool); renderPanel(); updateBtns();
    requestAnimationFrame(function () { resizeCanvas(); if (refit !== false) fit(); });
  }
  function hide() { if (built && V.cp !== null) finishPen(); }
  function reset() { V.cp = null; V.data = null; clearSel(); V.pen = null; hist.clear(); }

  FS.VectorEditor = {
    init: function (app) { A = app; },
    open: open, show: show, hide: hide, reset: reset, current: function () { return V.cp; },
    view: function () { return { s: V.s, ox: V.ox, oy: V.oy }; }
  };
})();

/* ============================================================
 * ===== ファイル: image-import.js (元 fontstudio-image-import.js) =====
 * ============================================================ */
;/* Font Studio — image-import.js : Phase 4 手書き画像インポート（切り出し・背景除去・輪郭抽出・登録） */
(function () {
  'use strict';
  var FS = window.FS = window.FS || {};
  var esc = FS.esc, hex = FS.hex;
  var A = null;
  var MAXDIM = 2400;

  /* ================= 画像処理（純関数） ================= */
  function otsu(vals, n) {
    var hist = new Float64Array(256), i;
    for (i = 0; i < n; i++) hist[vals[i]]++;
    var total = n, sum = 0; for (i = 0; i < 256; i++) sum += i * hist[i];
    var sB = 0, wB = 0, best = -1, thr = 128;
    for (i = 0; i < 256; i++) {
      wB += hist[i]; if (!wB) continue;
      var wF = total - wB; if (!wF) break;
      sB += i * hist[i];
      var mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) * (mB - mF);
      if (v > best) { best = v; thr = i; }
    }
    return thr + 1;
  }
  /* 積分画像による箱ぼかし（照明ムラ推定用） */
  function boxBlur(gray, W, H, r) {
    var iw = W + 1, integ = new Int32Array(iw * (H + 1)), x, y;
    for (y = 0; y < H; y++) {
      var row = 0;
      for (x = 0; x < W; x++) { row += gray[y * W + x]; integ[(y + 1) * iw + x + 1] = integ[y * iw + x + 1] + row; }
    }
    var out = new Uint8Array(W * H);
    for (y = 0; y < H; y++) {
      var y0 = Math.max(0, y - r), y1 = Math.min(H, y + r + 1);
      for (x = 0; x < W; x++) {
        var x0 = Math.max(0, x - r), x1 = Math.min(W, x + r + 1);
        var s = integ[y1 * iw + x1] - integ[y0 * iw + x1] - integ[y1 * iw + x0] + integ[y0 * iw + x0];
        out[y * W + x] = s / ((x1 - x0) * (y1 - y0));
      }
    }
    return out;
  }
  /* 連結成分（8近傍） */
  function components(mask, W, H) {
    var labels = new Int32Array(W * H), stack = new Int32Array(W * H), comps = [], id = 0;
    for (var s = 0; s < W * H; s++) {
      if (!mask[s] || labels[s]) continue;
      id++; var sp = 0, minx = W, miny = H, maxx = 0, maxy = 0, area = 0;
      stack[sp++] = s; labels[s] = id;
      while (sp) {
        var p = stack[--sp], px = p % W, py = (p / W) | 0; area++;
        if (px < minx) minx = px; if (px > maxx) maxx = px; if (py < miny) miny = py; if (py > maxy) maxy = py;
        for (var dy = -1; dy <= 1; dy++) {
          var ny = py + dy; if (ny < 0 || ny >= H) continue;
          for (var dx = -1; dx <= 1; dx++) {
            var nx = px + dx; if (nx < 0 || nx >= W) continue;
            var q = ny * W + nx;
            if (mask[q] && !labels[q]) { labels[q] = id; stack[sp++] = q; }
          }
        }
      }
      comps.push({ x0: minx, y0: miny, x1: maxx + 1, y1: maxy + 1, area: area });
    }
    return comps;
  }
  function percentile(arr, p) {
    if (!arr.length) return 0;
    var a = arr.slice().sort(function (x, y) { return x - y; });
    return a[Math.min(a.length - 1, Math.floor(a.length * p))];
  }

  /* マーチングスクエアで等高線を取り、ループ（折れ線）の配列を返す。value >= t が内側 */
  function marching(field, W, H, t) {
    var pos = new Map(), adj = new Map();
    function ptKey(kind, x, y) { return (y * W + x) * 2 + kind; }
    function pH(x, y, a, b) { var k = ptKey(0, x, y); if (!pos.has(k)) pos.set(k, [x + (t - a) / (b - a), y]); return k; }
    function pV(x, y, a, b) { var k = ptKey(1, x, y); if (!pos.has(k)) pos.set(k, [x, y + (t - a) / (b - a)]); return k; }
    function link(a, b) {
      if (!adj.has(a)) adj.set(a, []); if (!adj.has(b)) adj.set(b, []);
      adj.get(a).push(b); adj.get(b).push(a);
    }
    for (var y = 0; y < H - 1; y++) {
      for (var x = 0; x < W - 1; x++) {
        var a = field[y * W + x], b = field[y * W + x + 1], c = field[(y + 1) * W + x + 1], d = field[(y + 1) * W + x];
        var cs = (a >= t ? 8 : 0) | (b >= t ? 4 : 0) | (c >= t ? 2 : 0) | (d >= t ? 1 : 0);
        if (cs === 0 || cs === 15) continue;
        var T = function () { return pH(x, y, a, b); }, B = function () { return pH(x, y + 1, d, c); };
        var L = function () { return pV(x, y, a, d); }, R = function () { return pV(x + 1, y, b, c); };
        switch (cs) {
          case 1: case 14: link(L(), B()); break;
          case 2: case 13: link(B(), R()); break;
          case 3: case 12: link(L(), R()); break;
          case 4: case 11: link(T(), R()); break;
          case 6: case 9: link(T(), B()); break;
          case 7: case 8: link(T(), L()); break;
          case 5: if ((a + b + c + d) / 4 >= t) { link(T(), L()); link(R(), B()); } else { link(T(), R()); link(L(), B()); } break;
          case 10: if ((a + b + c + d) / 4 >= t) { link(T(), R()); link(L(), B()); } else { link(T(), L()); link(R(), B()); } break;
        }
      }
    }
    var loops = [], seen = new Set();
    adj.forEach(function (_, start) {
      if (seen.has(start)) return;
      var pts = [], prev = -1, cur = start, guard = 0;
      for (;;) {
        seen.add(cur); pts.push(pos.get(cur));
        var nb = adj.get(cur), nxt = nb[0] === prev ? nb[1] : nb[0];
        if (nb.length === 2 && nb[0] === nb[1]) nxt = nb[0];
        if (nxt === undefined || nxt === start || seen.has(nxt) || ++guard > 5000000) break;
        prev = cur; cur = nxt;
      }
      if (pts.length >= 3) loops.push(pts);
    });
    return loops;
  }
  function polyArea(pts) {
    var s = 0, n = pts.length;
    for (var i = 0; i < n; i++) { var p = pts[i], q = pts[(i + 1) % n]; s += p[0] * q[1] - q[0] * p[1]; }
    return s / 2;
  }
  function pointInPoly(pts, x, y) { // 偶奇
    var inside = false, n = pts.length;
    for (var i = 0, j = n - 1; i < n; j = i++) {
      var a = pts[i], b = pts[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
    return inside;
  }
  function rdp(pts, eps) {
    var n = pts.length; if (n < 3) return pts.slice();
    var keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1;
    var st = [[0, n - 1]];
    while (st.length) {
      var r = st.pop(), lo = r[0], hi = r[1], a = pts[lo], b = pts[hi];
      var dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, md = -1, mi = -1;
      for (var i = lo + 1; i < hi; i++) {
        var p = pts[i], d;
        if (l2 === 0) d = Math.hypot(p[0] - a[0], p[1] - a[1]);
        else { var t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)); d = Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); }
        if (d > md) { md = d; mi = i; }
      }
      if (md > eps) { keep[mi] = 1; st.push([lo, mi], [mi, hi]); }
    }
    var out = []; for (var k = 0; k < n; k++) if (keep[k]) out.push(pts[k]);
    return out;
  }
  function simplifyClosed(pts, eps) {
    var n = pts.length; if (n < 6) return pts;
    var far = 0, fd = -1;
    for (var i = 1; i < n; i++) { var d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]); if (d > fd) { fd = d; far = i; } }
    var A1 = pts.slice(0, far + 1), B1 = pts.slice(far).concat([pts[0]]);
    return rdp(A1, eps).slice(0, -1).concat(rdp(B1, eps).slice(0, -1));
  }
  /* 折れ線 → ベジェのノード（急な角はコーナーのまま） */
  function toNodes(pts, cornerDeg) {
    var n = pts.length, out = [], lim = cornerDeg * Math.PI / 180;
    for (var i = 0; i < n; i++) {
      var p = pts[(i - 1 + n) % n], v = pts[i], q = pts[(i + 1) % n];
      var d1x = v[0] - p[0], d1y = v[1] - p[1], d2x = q[0] - v[0], d2y = q[1] - v[1];
      var l1 = Math.hypot(d1x, d1y), l2 = Math.hypot(d2x, d2y);
      var node = { x: v[0], y: v[1], ix: null, iy: null, ox: null, oy: null, t: 'c' };
      if (l1 > 1e-9 && l2 > 1e-9) {
        var ang = Math.acos(Math.max(-1, Math.min(1, (d1x * d2x + d1y * d2y) / (l1 * l2))));
        if (ang <= lim) {
          var tx = q[0] - p[0], ty = q[1] - p[1], tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
          node.ix = v[0] - tx * l1 / 3; node.iy = v[1] - ty * l1 / 3;
          node.ox = v[0] + tx * l2 / 3; node.oy = v[1] + ty * l2 / 3; node.t = 's';
        }
      }
      out.push(node);
    }
    return out;
  }
  FS.imgproc = { otsu: otsu, marching: marching, simplifyClosed: simplifyClosed, toNodes: toNodes, components: components };

  /* ================= 状態 ================= */
  var I = {
    src: null, W: 0, H: 0, gray: null, norm: null, normShade: null, mask: null, thr: 128,
    maskCanvas: null, inkCanvas: null, name: '',
    P: { auto: true, thr: 128, invert: false, shade: true, frames: true, merge: 100, vertical: false,
      cols: 5, rows: 5, mT: 0, mB: 0, mL: 0, mR: 0, ref: 800, place: 'auto', smooth: 1.0, corner: 50, speck: 12, overwrite: false,
      regMode: 'vector', pgw: 20, pgwn: 12, pgh: 20, pthr: 40, pfit: false },
    cells: [], nextId: 1, sel: null, undo: [], redo: [],
    s: 1, ox: 0, oy: 0, w: 0, h: 0, dpr: 1, show: 'overlay', tool: 'cut', drag: null, space: false, pointers: new Map(), gest: null
  };
  var built = false, root, cv, ctx, wrap, C = null, raf = 0, tmr = 0;
  var $ = function (s) { return root.querySelector(s); };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function cellById(id) { for (var i = 0; i < I.cells.length; i++) if (I.cells[i].id === id) return I.cells[i]; return null; }
  function selCell() { return I.sel === null ? null : cellById(I.sel); }
  function snapState() { return JSON.stringify({ cells: I.cells, nextId: I.nextId, sel: I.sel }); }
  function pushUndo() { I.undo.push(snapState()); if (I.undo.length > 80) I.undo.shift(); I.redo.length = 0; }
  function restoreState(s) { var o = JSON.parse(s); I.cells = o.cells; I.nextId = o.nextId; I.sel = o.sel; }
  function undo() { if (!I.undo.length) return; I.redo.push(snapState()); restoreState(I.undo.pop()); refreshAll(); }
  function redo() { if (!I.redo.length) return; I.undo.push(snapState()); restoreState(I.redo.pop()); refreshAll(); }

  /* ================= 画像の読み込み・二値化 ================= */
  function loadFile(file) {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|gif|bmp)$/.test(file.type) && !/\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name)) { A.toast('PNG・JPGなどの画像ファイルを選んでください', true); return; }
    if (file.size > 60 * 1024 * 1024) { A.toast('画像が大きすぎます（60MBまで）', true); return; }
    var url = URL.createObjectURL(file), img = new Image();
    img.onerror = function () { URL.revokeObjectURL(url); A.toast('画像を読み込めませんでした', true); };
    img.onload = function () {
      URL.revokeObjectURL(url);
      var w0 = img.naturalWidth, h0 = img.naturalHeight; if (!w0 || !h0) { A.toast('画像を読み込めませんでした', true); return; }
      var sc = Math.min(1, MAXDIM / Math.max(w0, h0)), W = Math.max(1, Math.round(w0 * sc)), H = Math.max(1, Math.round(h0 * sc));
      var c = document.createElement('canvas'); c.width = W; c.height = H;
      var x = c.getContext('2d', { willReadFrequently: true });
      x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.drawImage(img, 0, 0, W, H);
      var d = x.getImageData(0, 0, W, H).data, g = new Uint8Array(W * H);
      for (var i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (d[j] * 299 + d[j + 1] * 587 + d[j + 2] * 114) / 1000;
      I.src = c; I.W = W; I.H = H; I.gray = g; I.norm = null; I.normShade = null; I.name = file.name;
      I.cells = []; I.nextId = 1; I.sel = null; I.undo = []; I.redo = [];
      computeMask(); fit(); refreshAll();
      A.toast(sc < 1 ? '読み込みました（処理用に ' + W + '×' + H + ' に縮小）' : '読み込みました（' + W + '×' + H + '）');
    };
    img.src = url;
  }
  function computeMask() {
    if (!I.gray) return;
    var P = I.P, n = I.W * I.H, i;
    if (I.normShade !== P.shade || !I.norm) {
      if (P.shade) {
        var bg = boxBlur(I.gray, I.W, I.H, Math.max(8, Math.round(Math.max(I.W, I.H) / 24))), nm = new Uint8Array(n);
        for (i = 0; i < n; i++) nm[i] = Math.min(255, I.gray[i] * 255 / Math.max(bg[i], 1));
        I.norm = nm;
      } else I.norm = I.gray;
      I.normShade = P.shade;
    }
    if (P.auto) { I.thr = otsu(I.norm, n); } else I.thr = P.thr;
    var m = new Uint8Array(n), thr = I.thr, inv = P.invert;
    for (i = 0; i < n; i++) m[i] = (inv ? I.norm[i] >= thr : I.norm[i] < thr) ? 1 : 0;
    I.mask = m;
    var mc = I.maskCanvas || (I.maskCanvas = document.createElement('canvas')), ic = I.inkCanvas || (I.inkCanvas = document.createElement('canvas'));
    mc.width = ic.width = I.W; mc.height = ic.height = I.H;
    var mi = mc.getContext('2d').createImageData(I.W, I.H), ii = ic.getContext('2d').createImageData(I.W, I.H), a = mi.data, b = ii.data;
    for (i = 0; i < n; i++) {
      var k = i * 4, v = m[i] ? 0 : 255;
      a[k] = a[k + 1] = a[k + 2] = v; a[k + 3] = 255;
      if (m[i]) { b[k] = 36; b[k + 1] = 87; b[k + 2] = 245; b[k + 3] = 200; }
    }
    mc.getContext('2d').putImageData(mi, 0, 0); ic.getContext('2d').putImageData(ii, 0, 0);
    var sl = $('#iThr'); if (sl) { sl.value = I.thr; $('#iThrV').textContent = I.thr; }
    draw();
  }
  function scheduleMask() { clearTimeout(tmr); tmr = setTimeout(function () { computeMask(); renderTiles(); renderCellPanel(); }, 120); }

  /* ================= 切り出し ================= */
  function sortCells(list, charSize) {
    var th = charSize * 0.6, out = [];
    if (!I.P.vertical) {
      list.sort(function (a, b) { return (a.y + a.h / 2) - (b.y + b.h / 2); });
      var line = [], ly = 0;
      list.forEach(function (c) {
        var cy = c.y + c.h / 2;
        if (line.length && Math.abs(cy - ly / line.length) > th) { line.sort(function (a, b) { return a.x - b.x; }); out = out.concat(line); line = []; ly = 0; }
        line.push(c); ly += cy;
      });
      line.sort(function (a, b) { return a.x - b.x; }); out = out.concat(line);
    } else {
      list.sort(function (a, b) { return (b.x + b.w / 2) - (a.x + a.w / 2); });
      var col = [], cx = 0;
      list.forEach(function (c) {
        var x = c.x + c.w / 2;
        if (col.length && Math.abs(x - cx / col.length) > th) { col.sort(function (a, b) { return a.y - b.y; }); out = out.concat(col); col = []; cx = 0; }
        col.push(c); cx += x;
      });
      col.sort(function (a, b) { return a.y - b.y; }); out = out.concat(col);
    }
    return out;
  }
  function charSizeOf(list) { return Math.max(8, percentile(list.map(function (c) { return Math.max(c.w, c.h); }), 0.6)); }

  function autoDetect() {
    if (!I.mask) { A.toast('先に画像を開いてください', true); return; }
    var P = I.P, comps = components(I.mask, I.W, I.H);
    comps = comps.filter(function (c) { return c.area >= Math.max(3, P.speck); });
    if (P.frames) comps = comps.filter(function (c) { return !((c.x1 - c.x0) > I.W * 0.5 || (c.y1 - c.y0) > I.H * 0.5); });
    if (!comps.length) { A.toast('文字が見つかりませんでした。しきい値を調整してください', true); return; }
    var dims = comps.map(function (c) { return Math.max(c.x1 - c.x0, c.y1 - c.y0); });
    var size = Math.max(8, percentile(dims, 0.9)), f = P.merge / 100;
    var gx = size * 0.15 * f, gy = size * 0.5 * f, lim = size * 1.5 * Math.max(1, f);
    var boxes = comps.map(function (c) { return { x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1 }; }), changed = true, pass = 0;
    function ovl(a0, a1, b0, b1) { return Math.min(a1, b1) - Math.max(a0, b0); }
    while (changed && pass++ < 60) {
      changed = false;
      for (var i = 0; i < boxes.length && !changed; i++) {
        for (var j = i + 1; j < boxes.length; j++) {
          var a = boxes[i], b = boxes[j];
          var ox = ovl(a.x0, a.x1, b.x0, b.x1), oy = ovl(a.y0, a.y1, b.y0, b.y1);
          var minW = Math.min(a.x1 - a.x0, b.x1 - b.x0), minH = Math.min(a.y1 - a.y0, b.y1 - b.y0);
          var gapX = -ox, gapY = -oy, merge = false;
          if (ox > 0 && oy > 0) merge = true;
          else if (ox >= 0.3 * minW && gapY < gy) merge = true;
          else if (oy >= 0.5 * minH && gapX < gx) merge = true;
          if (merge && !(ox > 0 && oy > 0)) {
            var mw = Math.max(a.x1, b.x1) - Math.min(a.x0, b.x0), mh = Math.max(a.y1, b.y1) - Math.min(a.y0, b.y0);
            if (mw > lim || mh > lim) merge = false; // 文字2つ分になる結合はしない
          }
          if (merge) {
            a.x0 = Math.min(a.x0, b.x0); a.y0 = Math.min(a.y0, b.y0); a.x1 = Math.max(a.x1, b.x1); a.y1 = Math.max(a.y1, b.y1);
            boxes.splice(j, 1); changed = true; break;
          }
        }
      }
    }
    pushUndo();
    var cells = boxes.map(function (b) {
      var pad = 2, x0 = Math.max(0, b.x0 - pad), y0 = Math.max(0, b.y0 - pad), x1 = Math.min(I.W, b.x1 + pad), y1 = Math.min(I.H, b.y1 + pad);
      return { id: 0, x: x0, y: y0, w: x1 - x0, h: y1 - y0, kind: 'auto', char: '', dx: 0, dy: 0, sc: 100, adv: null };
    });
    cells = sortCells(cells, size);
    cells.forEach(function (c) { c.id = I.nextId++; });
    I.cells = cells; I.sel = cells.length ? cells[0].id : null;
    refreshAll(); A.toast(cells.length + '個の文字を検出しました。文字を割り当ててください');
  }
  function gridSplit() {
    if (!I.mask) { A.toast('先に画像を開いてください', true); return; }
    var P = I.P, cols = Math.max(1, P.cols | 0), rows = Math.max(1, P.rows | 0);
    var x0 = P.mL, y0 = P.mT, w = I.W - P.mL - P.mR, h = I.H - P.mT - P.mB;
    if (w < cols * 4 || h < rows * 4) { A.toast('余白が大きすぎます', true); return; }
    if (cols * rows > 1500) { A.toast('セルが多すぎます（1500個まで）', true); return; }
    pushUndo();
    var cells = [], cw = w / cols, chh = h / rows;
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      var cx = P.vertical ? (cols - 1 - c) : c;
      cells.push({ id: I.nextId++, x: x0 + cx * cw, y: y0 + r * chh, w: cw, h: chh, kind: 'grid', char: '', dx: 0, dy: 0, sc: 100, adv: null });
    }
    if (P.vertical) { cells.sort(function (a, b) { return (b.x - a.x) || (a.y - b.y); }); }
    I.cells = cells; I.sel = cells[0].id; refreshAll();
    A.toast(cells.length + '個のセルを作りました');
  }

  /* ================= セル→グリフ（ベクター／ピクセル） ================= */
  /* S = {W,H,mask}（画像1枚ぶんの二値化結果）、P = パラメーター */
  function cellInk(c, S) {
    var x0 = Math.max(0, Math.floor(c.x)), y0 = Math.max(0, Math.floor(c.y)), x1 = Math.min(S.W, Math.ceil(c.x + c.w)), y1 = Math.min(S.H, Math.ceil(c.y + c.h));
    var minx = 1e9, miny = 1e9, maxx = -1, maxy = -1, cnt = 0;
    for (var y = y0; y < y1; y++) for (var x = x0; x < x1; x++) if (S.mask[y * S.W + x]) {
      cnt++; if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y;
    }
    return cnt ? { x0: minx, y0: miny, x1: maxx + 1, y1: maxy + 1, cnt: cnt } : null;
  }
  /* セル内の輪郭を取り、画像座標のループ [{pts, hole}] を返す */
  function traceCell(c, S, P) {
    var x0 = Math.max(0, Math.floor(c.x)), y0 = Math.max(0, Math.floor(c.y)), x1 = Math.min(S.W, Math.ceil(c.x + c.w)), y1 = Math.min(S.H, Math.ceil(c.y + c.h));
    var sw = x1 - x0, sh = y1 - y0; if (sw < 1 || sh < 1) return [];
    // 小さい画像は整数倍に拡大してから輪郭を取る（細い線が消えないように）
    var k = Math.max(sw, sh) < 100 ? Math.min(8, Math.ceil(160 / Math.max(sw, sh))) : 1;
    var pad = 3, w = sw * k + pad * 2, h = sh * k + pad * 2;
    var raw = new Float32Array(w * h), x, y, i, j;
    for (y = 0; y < sh; y++) for (x = 0; x < sw; x++) if (S.mask[(y + y0) * S.W + x + x0]) {
      for (j = 0; j < k; j++) for (i = 0; i < k; i++) raw[(y * k + j + pad) * w + x * k + i + pad] = 1;
    }
    var f = new Float32Array(w * h);
    for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) {
      var s = 0;
      for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) s += raw[(y + dy) * w + x + dx];
      f[y * w + x] = s / 9;
    }
    var loops = marching(f, w, h, 0.45), out = [];
    loops.forEach(function (pts) {
      var pp = pts.map(function (p) { return [(p[0] - pad + 0.5) / k + x0, (p[1] - pad + 0.5) / k + y0]; });
      if (Math.abs(polyArea(pp)) < P.speck / (k > 1 ? 4 : 1)) return;
      var sp = simplifyClosed(pp, P.smooth / (k > 1 ? Math.sqrt(k) : 1)); if (sp.length >= 3) out.push({ pts: sp });
    });
    out.forEach(function (l, i2) {
      var depth = 0, p0 = l.pts[0];
      out.forEach(function (m, j2) { if (i2 !== j2 && pointInPoly(m.pts, p0[0] + 1e-3, p0[1] + 1e-3)) depth++; });
      l.hole = depth % 2 === 1;
    });
    return out;
  }
  function medianInk(cells, S) {
    var hs = [];
    cells.forEach(function (c) { var k = cellInk(c, S); if (k) hs.push(k.y1 - k.y0); });
    return hs.length ? percentile(hs, 0.5) : 1;
  }
  function medianInkHeight() { return medianInk(I.cells, I); }
  function isWideCp(cp) {
    return (cp >= 0x3000 && cp <= 0x30FF) || (cp >= 0x3400 && cp <= 0x9FFF) || (cp >= 0xF900 && cp <= 0xFAFF) || (cp >= 0xFF00 && cp <= 0xFF60) || cp >= 0x20000;
  }
  /* 画像座標 → フォント単位の変換（X = kx*px + bx, Y = ky*py + by）を決める。advFixedを渡すと文字幅を固定する */
  function layoutCell(c, S, medH, P, m, advFixed) {
    var ink = cellInk(c, S); if (!ink) return null;
    var cp = c.char ? c.char.codePointAt(0) : 0x3042, wide = isWideCp(cp);
    var minx = ink.x0, maxx = ink.x1, miny = ink.y0, maxy = ink.y1;
    var place = P.place === 'auto' ? (c.kind === 'grid' ? 'frame' : (wide ? 'center' : 'base')) : P.place;
    var em = m.ascender - m.descender, side = Math.round(m.upm * 0.05), k, mapX, mapY, adv;
    if (place === 'frame') {
      k = (P.kUnits != null ? P.kUnits : em / c.h) * (c.sc / 100);
      var cy0 = c.y + c.h;
      mapY = function (py) { return (cy0 - py) * k + m.descender; };
      if (wide || advFixed) { adv = advFixed || m.upm; var ccx = c.x + c.w / 2; mapX = function (px) { return (px - ccx) * k + adv / 2; }; }
      else { mapX = function (px) { return (px - minx) * k + side; }; adv = Math.round((maxx - minx) * k + side * 2); }
    } else {
      k = (P.kUnits != null ? P.kUnits : P.ref / medH) * (c.sc / 100);
      if (place === 'center') {
        adv = advFixed || Math.max(m.upm, Math.round((maxx - minx) * k + side * 2));
        var mx = (minx + maxx) / 2, my = (miny + maxy) / 2, cyT = (m.ascender + m.descender) / 2;
        mapX = function (px) { return (px - mx) * k + adv / 2; }; mapY = function (py) { return (my - py) * k + cyT; };
      } else {
        adv = advFixed || Math.round((maxx - minx) * k + side * 2);
        mapX = function (px) { return (px - minx) * k + side; }; mapY = function (py) { return (maxy - py) * k; };
      }
    }
    var dx = c.dx || 0, dy = c.dy || 0;
    return { adv: adv, bx: mapX(0) + dx, kx: mapX(1) - mapX(0), by: mapY(0) + dy, ky: mapY(1) - mapY(0), ink: ink };
  }
  function buildVector(c, S, medH, P, m) {
    var loops = traceCell(c, S, P); if (!loops.length) return null;
    var lay = layoutCell(c, S, medH, P, m); if (!lay) return null;
    var paths = [];
    function mx(x) { return lay.kx * x + lay.bx; } function my(y) { return lay.ky * y + lay.by; }
    loops.forEach(function (l, i) {
      var nodes = toNodes(l.pts, P.corner).map(function (n) {
        var o = { x: mx(n.x), y: my(n.y), ix: null, iy: null, ox: null, oy: null, t: n.t };
        if (n.ix !== null) { o.ix = mx(n.ix); o.iy = my(n.iy); }
        if (n.ox !== null) { o.ox = mx(n.ox); o.oy = my(n.oy); }
        return o;
      });
      paths.push({ id: 'p' + (i + 1), closed: true, fill: true, hole: l.hole, stroke: 0, cap: 'round', join: 'round', nodes: nodes });
    });
    var adv = (c.adv != null && c.adv >= 0) ? c.adv : lay.adv;
    return { kind: 'vector', paths: paths, advance: Math.round(adv) };
  }
  /* 面積加重のカバー率（画像外は0として数える） */
  function coverage(S, x0, y0, x1, y1) {
    var ix0 = Math.floor(x0), ix1 = Math.ceil(x1), iy0 = Math.floor(y0), iy1 = Math.ceil(y1), sum = 0, area = 0;
    for (var y = iy0; y < iy1; y++) {
      var wy = Math.min(y + 1, y1) - Math.max(y, y0); if (wy <= 0) continue;
      for (var x = ix0; x < ix1; x++) {
        var wx = Math.min(x + 1, x1) - Math.max(x, x0); if (wx <= 0) continue;
        var w = wx * wy; area += w;
        if (x >= 0 && y >= 0 && x < S.W && y < S.H && S.mask[y * S.W + x]) sum += w;
      }
    }
    return area > 0 ? sum / area : 0;
  }
  /* 拡大されたドット絵（1ドット＝s×sピクセル）の判定。mode: 'off' | 'auto' | 2以上の整数 */
  function detectBlock(S, x0, y0, w, h, mode) {
    if (!mode || mode === 'off') return 1;
    function uniform(s) {
      for (var by = 0; by < h / s; by++) for (var bx = 0; bx < w / s; bx++) {
        var v = S.mask[(y0 + by * s) * S.W + x0 + bx * s];
        for (var dy = 0; dy < s; dy++) for (var dx = 0; dx < s; dx++) if (S.mask[(y0 + by * s + dy) * S.W + x0 + bx * s + dx] !== v) return false;
      }
      return true;
    }
    if (mode !== 'auto') { var f = parseInt(mode, 10); return f >= 2 ? f : 1; }
    for (var s = Math.min(16, Math.floor(Math.min(w, h) / 2)); s >= 2; s--) if (w % s === 0 && h % s === 0 && uniform(s)) return s;
    return 1;
  }
  /* ドットをそのまま（再サンプリングせず）取り込む。2pxの線は2ドットの線のまま残る */
  function buildPixelExact(c, S, P, m) {
    var x0 = Math.round(c.x), y0 = Math.round(c.y), w = Math.round(c.w), h = Math.round(c.h);
    var s = detectBlock(S, x0, y0, w, h, P.pblock), forced = P.pblock && P.pblock !== 'off' && P.pblock !== 'auto';
    var gw = Math.floor(w / s), gh = Math.floor(h / s); if (gw < 1 || gh < 1) return null;
    var off = forced ? Math.floor(s / 2) : 0, cells = new Uint8Array(gw * gh), any = false, i, j;
    for (j = 0; j < gh; j++) for (i = 0; i < gw; i++) {
      var yy = Math.min(S.H - 1, y0 + j * s + off), xx = Math.min(S.W - 1, x0 + i * s + off);
      if (S.mask[yy * S.W + xx]) { cells[j * gw + i] = 1; any = true; }
    }
    if (!any) return null;
    var em = m.ascender - m.descender, cp = c.char ? c.char.codePointAt(0) : 0x3042, wide = isWideCp(cp);
    var k = (P.kUnits != null ? P.kUnits : em / h) * (c.sc / 100), u = Math.max(1, Math.round(k * s));
    var place = P.place === 'auto' ? (c.kind === 'grid' ? 'frame' : (wide ? 'center' : 'base')) : P.place;
    var dyR = Math.round((c.dy || 0) / u), dxC = Math.round((c.dx || 0) / u), base;
    if (place === 'frame') base = gh - Math.round(-m.descender / u);
    else if (place === 'center') base = Math.round(((m.ascender + m.descender) / 2 + gh * u / 2) / u);
    else base = gh;
    base += dyR;
    var padTop = Math.max(0, -base), padBot = Math.max(0, base - gh), H = gh + padTop + padBot;
    var pl, wcols;
    if (wide) { wcols = Math.max(gw, Math.round(m.upm / u)); pl = Math.floor((wcols - gw) / 2); }
    else { var side = Math.round(m.upm * 0.05 / u); pl = side; wcols = gw + side * 2; }
    pl = Math.max(0, pl + dxC); var total = Math.max(wcols, pl + gw), pr = total - pl - gw;
    var rows = [], zero = new Array(total + 1).join('0');
    for (j = 0; j < padTop; j++) rows.push(zero);
    for (j = 0; j < gh; j++) {
      var r = new Array(pl + 1).join('0');
      for (i = 0; i < gw; i++) r += cells[j * gw + i] ? '1' : '0';
      rows.push(r + new Array(pr + 1).join('0'));
    }
    for (j = 0; j < padBot; j++) rows.push(zero);
    return { kind: 'pixel', data: { w: total, h: H, base: base + padTop, unit: u, rows: rows }, advance: (c.adv != null && c.adv >= 0) ? Math.round(c.adv) : total * u };
  }
  function buildPixel(c, S, medH, P, m) {
    if (P.pfit && c.w <= 128 && c.h <= 128) return buildPixelExact(c, S, P, m);
    var em = m.ascender - m.descender, cp = c.char ? c.char.codePointAt(0) : 0x3042, wide = isWideCp(cp), gw, gh;
    gh = Math.max(1, Math.min(128, P.pgh | 0)); gw = Math.max(1, Math.min(128, (wide ? P.pgw : P.pgwn) | 0));
    var u = Math.max(1, Math.round(em / gh)), base = Math.max(0, Math.min(gh, Math.round(m.ascender / u))), adv = gw * u;
    var lay = layoutCell(c, S, medH, P, m, adv); if (!lay) return null;
    var rows = [], any = false, thr = P.pthr / 100;
    for (var j = 0; j < gh; j++) {
      var Y1 = (base - j) * u, Y0 = Y1 - u, ya = (Y1 - lay.by) / lay.ky, yb = (Y0 - lay.by) / lay.ky, row = '';
      for (var i = 0; i < gw; i++) {
        var xa = (i * u - lay.bx) / lay.kx, xb = ((i + 1) * u - lay.bx) / lay.kx;
        var on = coverage(S, Math.min(xa, xb), Math.min(ya, yb), Math.max(xa, xb), Math.max(ya, yb)) >= thr;
        row += on ? '1' : '0'; if (on) any = true;
      }
      rows.push(row);
    }
    if (!any) return null;
    return { kind: 'pixel', data: { w: gw, h: gh, base: base, unit: u, rows: rows }, advance: (c.adv != null && c.adv >= 0) ? Math.round(c.adv) : adv };
  }
  function buildResult(c, S, medH, P, m) { return P.regMode === 'pixel' ? buildPixel(c, S, medH, P, m) : buildVector(c, S, medH, P, m); }
  /* 結果を、プロジェクトのグリフに書き込む */
  function applyResult(app, cp, r) {
    var Pj = app.project();
    if (!Pj.glyphs[cp]) app.register(cp);
    var g = Pj.glyphs[cp]; if (!g) return false;
    if (r.kind === 'pixel') { g.mode = 'pixel'; g.data = r.data; g.outline = FS.pixel.outline(r.data); }
    else {
      var data = { layers: [{ id: 'l1', name: '取り込み', visible: true, locked: false, paths: r.paths }], active: 'l1', nextId: r.paths.length + 2 };
      g.mode = 'vector'; g.data = data; g.outline = FS.vector.outline(data);
    }
    g.advance = r.advance;
    var bb = FS.vector.bbox(g.outline);
    if (bb) { g.lsb = Math.round(bb.minx); g.rsb = Math.round(g.advance - bb.maxx); }
    g.status = 'wip'; g.origin = null;
    app.glyphChanged(cp);
    return true;
  }
  function defaultParams() {
    return { place: 'auto', ref: 800, smooth: 1.0, corner: 50, speck: 12, regMode: 'vector', pgw: 20, pgwn: 12, pgh: 20, pthr: 40, pfit: false, pblock: 'off' };
  }
  FS.imgproc.build = buildResult; FS.imgproc.apply = applyResult; FS.imgproc.defaults = defaultParams;
  FS.imgproc.cellInk = cellInk; FS.imgproc.medianInk = medianInk; FS.imgproc.otsu = otsu; FS.imgproc.percentile = percentile; FS.imgproc.isWide = isWideCp;

  /* ================= 登録（シート） ================= */
  function registerCells(onlySel) {
    var P = A.project(); if (!P) return;
    var list = onlySel ? [selCell()].filter(Boolean) : I.cells;
    var targets = list.filter(function (c) { return c.char; });
    if (!targets.length) { A.toast('文字が割り当てられたセルがありません', true); return; }
    var byCp = new Map();
    targets.forEach(function (c) { byCp.set(c.char.codePointAt(0), c); });
    var dup = targets.length - byCp.size, exist = 0;
    byCp.forEach(function (c, cp) { var g = P.glyphs[cp]; if (g && g.mode) exist++; });
    function go() {
      var medH = medianInkHeight(), n = 0, miss = 0, m = P.metrics;
      byCp.forEach(function (c, cp) {
        var r = buildResult(c, I, medH, I.P, m);
        if (!r) { miss++; return; }
        if (applyResult(A, cp, r)) n++;
      });
      A.markDirty(); A.reload();
      A.toast(n + '字を' + (I.P.regMode === 'pixel' ? 'ピクセル' : 'ベクター') + 'のグリフとして登録しました' + (miss ? '（輪郭が取れなかった ' + miss + '字は除く）' : '') + (dup ? '（同じ文字は最後のセルを使用）' : ''));
    }
    if (exist && !I.P.overwrite) {
      A.ask('既存のグリフを上書き', '登録先のうち ' + exist + '字はすでに描画データがあります。上書きしますか？（上書きしたグリフは「元に戻す」で戻せません）', '上書きして登録', true).then(function (ok) { if (ok) go(); });
    } else go();
  }

  /* ================= 描画 ================= */
  function colors() {
    if (C) return C;
    var cs = getComputedStyle(document.documentElement), g = function (n) { return cs.getPropertyValue(n).trim(); };
    C = { ink: g('--ink'), bg: g('--cell'), line: g('--line'), accent: g('--accent'), guide: g('--guide'), muted: g('--muted'), panel: g('--panel'), font: g('--font') };
    return C;
  }
  function resizeCanvas() {
    var r = wrap.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    I.w = Math.max(10, r.width); I.h = Math.max(10, r.height); I.dpr = dpr;
    cv.style.width = I.w + 'px'; cv.style.height = I.h + 'px'; cv.width = Math.round(I.w * dpr); cv.height = Math.round(I.h * dpr);
    draw();
  }
  function draw() { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; paint(); }); }
  function fit() {
    if (!I.src) return;
    var s = Math.min((I.w - 20) / I.W, (I.h - 20) / I.H); I.s = Math.max(0.02, Math.min(16, s));
    I.ox = (I.w - I.W * I.s) / 2; I.oy = (I.h - I.H * I.s) / 2; zoomLabel(); draw();
  }
  function zoomLabel() { var z = $('#iZoom'); if (z) z.textContent = Math.round(I.s * 100) + '%'; }
  function zoomAt(f, cx, cy) {
    var ns = Math.max(0.02, Math.min(16, I.s * f)); f = ns / I.s;
    if (cx === undefined) { cx = I.w / 2; cy = I.h / 2; }
    I.ox = cx - (cx - I.ox) * f; I.oy = cy - (cy - I.oy) * f; I.s = ns; zoomLabel(); draw();
  }
  function paint() {
    if (!built || A.view() !== 'image') return;
    var c = colors(), s = I.s;
    ctx.setTransform(I.dpr, 0, 0, I.dpr, 0, 0); ctx.fillStyle = c.bg; ctx.fillRect(0, 0, I.w, I.h);
    if (!I.src) {
      ctx.fillStyle = c.muted; ctx.font = '15px ' + c.font; ctx.textAlign = 'center';
      ctx.fillText('ここに手書きの画像（PNG・JPG）をドラッグするか、「画像を開く」を押してください', I.w / 2, I.h / 2); ctx.textAlign = 'start'; return;
    }
    ctx.save(); ctx.translate(I.ox, I.oy); ctx.scale(s, s); ctx.imageSmoothingEnabled = s < 2;
    if (I.show === 'orig') ctx.drawImage(I.src, 0, 0);
    else if (I.show === 'mask') ctx.drawImage(I.maskCanvas, 0, 0);
    else { ctx.drawImage(I.src, 0, 0); ctx.drawImage(I.inkCanvas, 0, 0); }
    ctx.restore();
    I.cells.forEach(function (cl, idx) {
      var sel = cl.id === I.sel, x = I.ox + cl.x * s, y = I.oy + cl.y * s, w = cl.w * s, h = cl.h * s;
      ctx.lineWidth = sel ? 2 : 1; ctx.strokeStyle = sel ? c.guide : c.accent; ctx.strokeRect(x, y, w, h);
      if (sel) { ctx.fillStyle = 'rgba(228,51,124,.08)'; ctx.fillRect(x, y, w, h); }
      var label = (idx + 1) + (cl.char ? ' ' + cl.char : '');
      ctx.font = '12px ' + c.font; ctx.textBaseline = 'bottom';
      var tw = ctx.measureText(label).width + 6;
      ctx.fillStyle = sel ? c.guide : c.accent; ctx.fillRect(x, y - 15, tw, 15);
      ctx.fillStyle = '#fff'; ctx.fillText(label, x + 3, y - 1); ctx.textBaseline = 'alphabetic';
    });
    var sc = selCell();
    if (sc && I.tool === 'cut') {
      handles(sc).forEach(function (h) { ctx.fillStyle = c.panel; ctx.strokeStyle = c.guide; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.rect(h.x - 4, h.y - 4, 8, 8); ctx.fill(); ctx.stroke(); });
    }
    if (I.drag && I.drag.kind === 'new') {
      var d = I.drag; ctx.strokeStyle = c.guide; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5;
      ctx.strokeRect(Math.min(d.x0, d.x1), Math.min(d.y0, d.y1), Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0)); ctx.setLineDash([]);
    }
  }
  function handles(c) {
    var s = I.s, l = I.ox + c.x * s, t = I.oy + c.y * s, r = l + c.w * s, b = t + c.h * s, mx = (l + r) / 2, my = (t + b) / 2;
    return [{ x: l, y: t, hx: -1, hy: -1 }, { x: mx, y: t, hx: 0, hy: -1 }, { x: r, y: t, hx: 1, hy: -1 }, { x: r, y: my, hx: 1, hy: 0 },
      { x: r, y: b, hx: 1, hy: 1 }, { x: mx, y: b, hx: 0, hy: 1 }, { x: l, y: b, hx: -1, hy: 1 }, { x: l, y: my, hx: -1, hy: 0 }];
  }
  function toS(e) { var r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  function toI(e) { var p = toS(e); return [(p[0] - I.ox) / I.s, (p[1] - I.oy) / I.s]; }

  /* ================= ポインター ================= */
  function onDown(e) {
    cv.setPointerCapture(e.pointerId); I.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (I.pointers.size === 2) { startGesture(); e.preventDefault(); return; }
    if (I.pointers.size > 2 || I.gest || !I.src) return;
    e.preventDefault();
    var sp = toS(e), U = toI(e);
    if (I.tool === 'hand' || I.space || e.button === 1) { I.drag = { kind: 'pan', x: e.clientX, y: e.clientY, ox: I.ox, oy: I.oy }; return; }
    var sc = selCell();
    if (sc) {
      var hs = handles(sc);
      for (var i = 0; i < hs.length; i++) if (Math.hypot(sp[0] - hs[i].x, sp[1] - hs[i].y) <= 9) {
        pushUndo(); I.drag = { kind: 'resize', id: sc.id, h: hs[i], o: { x: sc.x, y: sc.y, w: sc.w, h: sc.h }, moved: false }; return;
      }
    }
    var hit = null;
    for (var j = I.cells.length - 1; j >= 0; j--) { var cl = I.cells[j]; if (U[0] >= cl.x && U[0] <= cl.x + cl.w && U[1] >= cl.y && U[1] <= cl.y + cl.h) { hit = cl; break; } }
    if (hit) {
      I.sel = hit.id; pushUndo(); I.drag = { kind: 'move', id: hit.id, start: U, o: { x: hit.x, y: hit.y }, moved: false };
      renderTiles(); renderCellPanel(); draw();
    } else { I.drag = { kind: 'new', x0: sp[0], y0: sp[1], x1: sp[0], y1: sp[1] }; }
  }
  function onMove(e) {
    var rec = I.pointers.get(e.pointerId); if (rec) { rec.x = e.clientX; rec.y = e.clientY; }
    if (I.gest) { doGesture(); return; }
    var d = I.drag; if (!d) return;
    if (d.kind === 'pan') { I.ox = d.ox + e.clientX - d.x; I.oy = d.oy + e.clientY - d.y; draw(); return; }
    var U = toI(e), sp = toS(e);
    if (d.kind === 'new') { d.x1 = sp[0]; d.y1 = sp[1]; draw(); return; }
    var c = cellById(d.id); if (!c) return;
    if (d.kind === 'move') {
      var dx = U[0] - d.start[0], dy = U[1] - d.start[1];
      if (!d.moved && Math.hypot(dx, dy) * I.s < 3) return;
      d.moved = true; c.x = Math.max(0, Math.min(I.W - c.w, d.o.x + dx)); c.y = Math.max(0, Math.min(I.H - c.h, d.o.y + dy)); draw();
    } else if (d.kind === 'resize') {
      d.moved = true; var o = d.o, h = d.h, x0 = o.x, y0 = o.y, x1 = o.x + o.w, y1 = o.y + o.h;
      if (h.hx < 0) x0 = Math.min(U[0], x1 - 4); if (h.hx > 0) x1 = Math.max(U[0], x0 + 4);
      if (h.hy < 0) y0 = Math.min(U[1], y1 - 4); if (h.hy > 0) y1 = Math.max(U[1], y0 + 4);
      c.x = Math.max(0, x0); c.y = Math.max(0, y0); c.w = Math.min(I.W, x1) - c.x; c.h = Math.min(I.H, y1) - c.y; draw();
    }
  }
  function onUp(e) {
    I.pointers.delete(e.pointerId); try { cv.releasePointerCapture(e.pointerId); } catch (x) { /* 無視 */ }
    if (I.gest) { if (I.pointers.size < 2) I.gest = null; return; }
    var d = I.drag; if (!d) return; I.drag = null;
    if (d.kind === 'pan') return;
    if (d.kind === 'new') {
      var x0 = (Math.min(d.x0, d.x1) - I.ox) / I.s, y0 = (Math.min(d.y0, d.y1) - I.oy) / I.s, w = Math.abs(d.x1 - d.x0) / I.s, h = Math.abs(d.y1 - d.y0) / I.s;
      if (w >= 6 && h >= 6) {
        pushUndo(); x0 = Math.max(0, x0); y0 = Math.max(0, y0); w = Math.min(w, I.W - x0); h = Math.min(h, I.H - y0);
        var c = { id: I.nextId++, x: x0, y: y0, w: w, h: h, kind: 'manual', char: '', dx: 0, dy: 0, sc: 100, adv: null };
        I.cells.push(c); I.sel = c.id; refreshAll();
      } else { I.sel = null; renderTiles(); renderCellPanel(); draw(); }
      return;
    }
    if (!d.moved) { I.undo.pop(); return; }
    renderTiles(); renderCellPanel(); draw();
  }
  function startGesture() {
    I.drag = null; var pts = Array.from(I.pointers.values());
    I.gest = { cx: (pts[0].x + pts[1].x) / 2, cy: (pts[0].y + pts[1].y) / 2, d: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1, s: I.s, ox: I.ox, oy: I.oy };
  }
  function doGesture() {
    var pts = Array.from(I.pointers.values()); if (pts.length < 2) return;
    var g = I.gest, r = cv.getBoundingClientRect();
    var cx = (pts[0].x + pts[1].x) / 2, cy = (pts[0].y + pts[1].y) / 2, d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
    var ns = Math.max(0.02, Math.min(16, g.s * d / g.d)), wx = (g.cx - r.left - g.ox) / g.s, wy = (g.cy - r.top - g.oy) / g.s;
    I.s = ns; I.ox = cx - r.left - wx * ns; I.oy = cy - r.top - wy * ns; zoomLabel(); draw();
  }

  /* ================= UI ================= */
  function refreshAll() { renderTiles(); renderCellPanel(); updateInfo(); draw(); }
  function updateInfo() {
    var n = I.cells.length, a = I.cells.filter(function (c) { return c.char; }).length;
    var el = $('#iInfo'); if (el) el.textContent = I.src ? (I.name + '　セル ' + n + '個／割り当て済み ' + a + '個') : '';
    var rb = $('[data-a=regall]'); if (rb) { rb.textContent = '割り当て済みをすべて登録（' + a + '字）'; rb.disabled = !a; }
    var rs = $('[data-a=regsel]'); if (rs) rs.disabled = !(selCell() && selCell().char);
  }
  function renderTiles() {
    if (!built) return;
    var el = $('#iTiles'), h = '';
    if (!I.cells.length) { el.innerHTML = '<p class="help" style="margin:8px">切り出したセルがここに並びます。右の「自動検出」「グリッド分割」を使うか、画像上をドラッグして切り抜いてください。</p>'; return; }
    I.cells.forEach(function (c, i) {
      h += '<div class="tile' + (c.id === I.sel ? ' sel' : '') + '" data-id="' + c.id + '"><canvas width="56" height="56"></canvas>' +
        '<div class="trow"><span class="tn">' + (i + 1) + '</span><input type="text" class="tch" maxlength="4" value="' + esc(c.char) + '" aria-label="文字"><button class="tx" title="削除">×</button></div></div>';
    });
    el.innerHTML = h;
    var tiles = el.querySelectorAll('.tile');
    I.cells.forEach(function (c, i) {
      var cx = tiles[i].querySelector('canvas').getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, 56, 56);
      if (!I.maskCanvas) return;
      var sc = Math.min(52 / c.w, 52 / c.h); cx.imageSmoothingEnabled = true;
      cx.drawImage(I.maskCanvas, c.x, c.y, c.w, c.h, (56 - c.w * sc) / 2, (56 - c.h * sc) / 2, c.w * sc, c.h * sc);
    });
    var st = el.querySelector('.tile.sel'); if (st) st.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    updateInfo();
  }
  function renderCellPanel() {
    if (!built) return;
    var c = selCell(), el = $('#iCellBody');
    if (!c) { el.innerHTML = '<p class="help">セルを選ぶと、文字・位置・大きさ・文字幅を調整できます。</p>'; paintPreview(); return; }
    el.innerHTML = '<div class="fld"><label><span>文字</span><input type="text" data-cf="char" maxlength="4" value="' + esc(c.char) + '"></label>' +
      '<label><span>拡大率（%）</span><input type="number" data-cf="sc" min="10" max="400" value="' + Math.round(c.sc) + '"></label>' +
      '<label><span>横ずれ（units）</span><input type="number" data-cf="dx" value="' + Math.round(c.dx) + '"></label>' +
      '<label><span>縦ずれ（units）</span><input type="number" data-cf="dy" value="' + Math.round(c.dy) + '"></label>' +
      '<label><span>文字幅（空欄＝自動）</span><input type="number" data-cf="adv" min="0" value="' + (c.adv == null ? '' : c.adv) + '"></label></div>';
    paintPreview();
  }
  function paintPreview() {
    var cvp = $('#iPv'); if (!cvp) return;
    var c = selCell(), ctx2 = cvp.getContext('2d'), dpr = window.devicePixelRatio || 1, W = 240, H = 240, col = colors();
    cvp.style.width = W + 'px'; cvp.style.height = H + 'px'; cvp.width = W * dpr; cvp.height = H * dpr;
    ctx2.setTransform(dpr, 0, 0, dpr, 0, 0); ctx2.clearRect(0, 0, W, H);
    var P = A.project(); if (!P) return; var m = P.metrics;
    var s = (H - 30) / (m.ascender - m.descender), oy = 15 + m.ascender * s, ox = 20;
    ctx2.strokeStyle = col.line; ctx2.strokeRect(ox + .5, 15.5, m.upm * s * 0.9, (m.ascender - m.descender) * s);
    ctx2.strokeStyle = col.guide; ctx2.beginPath(); ctx2.moveTo(0, Math.round(oy) + .5); ctx2.lineTo(W, Math.round(oy) + .5); ctx2.stroke();
    if (!c || !I.mask) return;
    var r = buildResult(c, I, medianInkHeight(), I.P, m);
    if (!r) { ctx2.fillStyle = col.muted; ctx2.fillText('輪郭を取れません（中に文字がありません）', 10, 30); return; }
    var outline = r.kind === 'pixel' ? FS.pixel.outline(r.data) : FS.vector.outline({ layers: [{ visible: true, paths: r.paths }] });
    ctx2.strokeStyle = col.accent; ctx2.setLineDash([5, 4]); ctx2.beginPath(); ctx2.moveTo(ox + r.advance * s + .5, 0); ctx2.lineTo(ox + r.advance * s + .5, H); ctx2.stroke(); ctx2.setLineDash([]);
    ctx2.fillStyle = col.ink; FS.pixel.drawOutline(ctx2, outline, ox, oy, s);
    ctx2.fillStyle = col.muted; ctx2.font = '11px ' + col.font; ctx2.fillText('文字幅 ' + r.advance, ox, H - 3);
  }

  function build() {
    root = document.getElementById('v-image');
    var P = I.P;
    root.innerHTML =
      '<div class="ed"><div class="edbar">' +
      '<div class="grp"><button data-a="open" class="primary">画像を開く</button><input type="file" id="iFile" accept="image/png,image/jpeg,image/webp,image/gif,image/bmp" hidden>' +
      '<button data-tool="cut" aria-pressed="true" title="ドラッグで切り抜き／セルの移動・サイズ変更">切り抜き</button><button data-tool="hand" aria-pressed="false" title="画像を動かす（Space+ドラッグでも可）">移動</button></div>' +
      '<div class="grp"><button data-show="orig" aria-pressed="false">元画像</button><button data-show="mask" aria-pressed="false">二値化</button><button data-show="overlay" aria-pressed="true">重ね</button></div>' +
      '<div class="grp"><button data-a="zoomout">−</button><span id="iZoom" class="zoomv"></span><button data-a="zoomin">＋</button><button data-a="fit">合わせる</button></div>' +
      '<div class="grp"><button data-a="undo">元に戻す</button><button data-a="redo">やり直し</button><button data-a="delcell" title="選択中のセルを削除（Delete）">セル削除</button></div>' +
      '<span id="iInfo" class="edinfo"></span></div>' +
      '<div class="edmain imain"><div class="icol"><div class="vwrap" id="iWrap"><canvas id="iCv"></canvas></div><div id="iTiles" class="tiles"></div></div>' +
      '<aside class="edpanel">' +
      '<h3>1. 背景除去・二値化</h3>' +
      '<label class="chk"><input type="checkbox" data-pp="auto"' + (P.auto ? ' checked' : '') + '> しきい値を自動で決める</label>' +
      '<label><span>しきい値 <b id="iThrV">128</b></span><input type="range" id="iThr" data-pp="thr" min="1" max="254" value="128"></label>' +
      '<label class="chk"><input type="checkbox" data-pp="shade"' + (P.shade ? ' checked' : '') + '> 照明のムラ・影を補正</label>' +
      '<label class="chk"><input type="checkbox" data-pp="invert"> 白い文字（暗い背景）を取り込む</label>' +
      '<h3>2. 文字ごとに切り出す</h3>' +
      '<div class="fld"><label><span>まとめる強さ（%）</span><input type="number" data-pp="merge" min="30" max="300" value="' + P.merge + '"></label>' +
      '<label><span>並び</span><select data-pp="vertical"><option value="0">横書き</option><option value="1">縦書き</option></select></label></div>' +
      '<label class="chk"><input type="checkbox" data-pp="frames"' + (P.frames ? ' checked' : '') + '> 罫線・大きな枠を無視する</label>' +
      '<div class="row"><button data-a="detect" class="primary">自動検出</button><button data-a="resort" title="現在のセルを読む順に並べ直す">並べ替え</button><button data-a="clearcells">全セル削除</button></div>' +
      '<div class="fld"><label><span>列数</span><input type="number" data-pp="cols" min="1" max="60" value="' + P.cols + '"></label><label><span>行数</span><input type="number" data-pp="rows" min="1" max="60" value="' + P.rows + '"></label>' +
      '<label><span>余白 上(px)</span><input type="number" data-pp="mT" min="0" value="0"></label><label><span>余白 下(px)</span><input type="number" data-pp="mB" min="0" value="0"></label>' +
      '<label><span>余白 左(px)</span><input type="number" data-pp="mL" min="0" value="0"></label><label><span>余白 右(px)</span><input type="number" data-pp="mR" min="0" value="0"></label></div>' +
      '<div class="row"><button data-a="grid">グリッド分割</button></div>' +
      '<p class="help">マス目の用紙は「グリッド分割」（各マスを字の枠として扱います）、自由に書いた紙は「自動検出」。濁点・半濁点は近い部分として自動でまとめます。うまく分かれないときは、画像上のドラッグで手動で切り抜けます。</p>' +
      '<h3>3. 文字を割り当てる</h3>' +
      '<textarea id="iAssign" placeholder="例: あいうえお かきくけこ …（セルの順に、1文字ずつ割り当てます）"></textarea>' +
      '<div class="row"><button data-a="assign">先頭から割り当て</button><button data-a="assignsel">選択セルから</button></div>' +
      '<p class="help">文字認識（OCR）は、ブラウザ内だけで十分な精度を出せないため、このバージョンでは手入力での割り当てです。下の一覧の入力欄で、1つずつ修正もできます。</p>' +
      '<h3>4. 位置・大きさ・文字幅</h3>' +
      '<div class="fld"><label><span>配置方式</span><select data-pp="place"><option value="auto">自動</option><option value="frame">枠を字の高さに合わせる</option><option value="center">中央に揃える</option><option value="base">ベースラインに揃える</option></select></label>' +
      '<label><span>基準の高さ（units）</span><input type="number" data-pp="ref" min="50" max="3000" value="' + P.ref + '"></label></div>' +
      '<div id="iCellBody"></div><canvas id="iPv" class="ipv"></canvas>' +
      '<h3>5. 輪郭の抽出</h3>' +
      '<div class="fld"><label><span>滑らかさ（px）</span><input type="number" data-pp="smooth" min="0.2" max="6" step="0.1" value="' + P.smooth + '"></label>' +
      '<label><span>角とみなす角度（度）</span><input type="number" data-pp="corner" min="15" max="120" value="' + P.corner + '"></label>' +
      '<label><span>小さな点の除去（px²）</span><input type="number" data-pp="speck" min="0" max="500" value="' + P.speck + '"></label></div>' +
      '<h3>6. グリフに登録</h3>' +
      '<label><span>登録方式</span><select data-pp="regMode"><option value="vector">ベクター（輪郭をなぞる）</option><option value="pixel">ピクセル（ドットに変換）</option></select></label>' +
      '<div class="fld"><label><span>ピクセル: 全角の幅</span><input type="number" data-pp="pgw" min="1" max="128" value="' + P.pgw + '"></label>' +
      '<label><span>ピクセル: 半角の幅</span><input type="number" data-pp="pgwn" min="1" max="128" value="' + P.pgwn + '"></label>' +
      '<label><span>ピクセル: 高さ</span><input type="number" data-pp="pgh" min="1" max="128" value="' + P.pgh + '"></label>' +
      '<label><span>ドットにする濃さ（%）</span><input type="number" data-pp="pthr" min="5" max="95" value="' + P.pthr + '"></label></div>' +
      '<label class="chk"><input type="checkbox" data-pp="pfit"> 小さい画像はピクセル数をそのまま使う（128px以下）</label>' +
      '<label class="chk"><input type="checkbox" data-pp="overwrite"> 既存のグリフを確認なしで上書き</label>' +
      '<div class="stack"><button data-a="regsel">選択中のセルだけ登録</button><button data-a="regall" class="primary">割り当て済みをすべて登録</button></div>' +
      '<p class="help">登録するとベクターのグリフになり、ベクターエディターで手直しできます。この取り込み画面の内容はブラウザに保存されません（登録したグリフは保存されます）。</p>' +
      '</aside></div></div>';
    cv = $('#iCv'); ctx = cv.getContext('2d'); wrap = $('#iWrap'); cv.style.touchAction = 'none';
    cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp); cv.addEventListener('pointercancel', onUp);
    wrap.addEventListener('wheel', function (e) {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) { var r = cv.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top); }
      else { I.ox -= e.shiftKey ? e.deltaY : e.deltaX; I.oy -= e.shiftKey ? 0 : e.deltaY; draw(); }
    }, { passive: false });
    ['dragenter', 'dragover'].forEach(function (n) { wrap.addEventListener(n, function (e) { e.preventDefault(); wrap.classList.add('drop'); }); });
    ['dragleave', 'drop'].forEach(function (n) { wrap.addEventListener(n, function (e) { e.preventDefault(); wrap.classList.remove('drop'); }); });
    wrap.addEventListener('drop', function (e) { var f = e.dataTransfer && e.dataTransfer.files[0]; if (f) loadFile(f); });
    root.addEventListener('click', onClick);
    $('#iFile').addEventListener('change', function (e) { var f = e.target.files[0]; e.target.value = ''; loadFile(f); });
    var panel = root.querySelector('.edpanel');
    panel.addEventListener('input', onParamInput); panel.addEventListener('change', onParamChange);
    $('#iCellBody').addEventListener('change', onCellField);
    $('#iTiles').addEventListener('click', function (e) {
      var t = e.target.closest('.tile'); if (!t) return; var id = +t.dataset.id;
      if (e.target.classList.contains('tx')) { pushUndo(); I.cells = I.cells.filter(function (c) { return c.id !== id; }); if (I.sel === id) I.sel = null; refreshAll(); return; }
      if (e.target.tagName === 'INPUT') { if (I.sel !== id) { I.sel = id; renderCellPanel(); draw(); root.querySelectorAll('.tile').forEach(function (q) { q.classList.toggle('sel', q === t); }); } return; }
      I.sel = id; renderTiles(); renderCellPanel(); draw();
    });
    $('#iTiles').addEventListener('change', function (e) {
      if (!e.target.classList.contains('tch')) return;
      var id = +e.target.closest('.tile').dataset.id, c = cellById(id); if (!c) return;
      pushUndo(); c.char = Array.from(e.target.value.trim())[0] || ''; e.target.value = c.char; renderCellPanel(); updateInfo(); draw();
    });
    if (window.ResizeObserver) new ResizeObserver(resizeCanvas).observe(wrap);
    new MutationObserver(function () { C = null; draw(); paintPreview(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    document.addEventListener('keydown', onKey);
    document.addEventListener('keyup', function (e) { if (e.code === 'Space') I.space = false; });
    built = true;
  }

  function onClick(e) {
    var t = e.target.closest('[data-tool]');
    if (t) { I.tool = t.dataset.tool; root.querySelectorAll('[data-tool]').forEach(function (b) { b.setAttribute('aria-pressed', String(b === t)); }); cv.style.cursor = I.tool === 'hand' ? 'grab' : 'crosshair'; draw(); return; }
    var sh = e.target.closest('[data-show]');
    if (sh) { I.show = sh.dataset.show; root.querySelectorAll('[data-show]').forEach(function (b) { b.setAttribute('aria-pressed', String(b === sh)); }); draw(); return; }
    var b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
    var a = b.dataset.a;
    if (a === 'open') $('#iFile').click();
    else if (a === 'zoomin') zoomAt(1.25); else if (a === 'zoomout') zoomAt(1 / 1.25); else if (a === 'fit') fit();
    else if (a === 'undo') undo(); else if (a === 'redo') redo();
    else if (a === 'delcell') delSel();
    else if (a === 'detect') autoDetect(); else if (a === 'grid') gridSplit();
    else if (a === 'resort') { pushUndo(); I.cells = sortCells(I.cells.slice(), charSizeOf(I.cells)); refreshAll(); }
    else if (a === 'clearcells') { if (!I.cells.length) return; pushUndo(); I.cells = []; I.sel = null; refreshAll(); }
    else if (a === 'assign') assign(false); else if (a === 'assignsel') assign(true);
    else if (a === 'regall') registerCells(false); else if (a === 'regsel') registerCells(true);
  }
  function delSel() { if (I.sel === null) return; pushUndo(); I.cells = I.cells.filter(function (c) { return c.id !== I.sel; }); I.sel = null; refreshAll(); }
  function assign(fromSel) {
    if (!I.cells.length) { A.toast('先にセルを作ってください', true); return; }
    var chars = Array.from($('#iAssign').value).filter(function (ch) { return !/\s/.test(ch); });
    if (!chars.length) { A.toast('割り当てる文字を入力してください', true); return; }
    var start = 0; if (fromSel && I.sel !== null) I.cells.forEach(function (c, i) { if (c.id === I.sel) start = i; });
    pushUndo();
    var n = 0; for (var i = 0; i < chars.length && start + i < I.cells.length; i++) { I.cells[start + i].char = chars[i]; n++; }
    refreshAll();
    var rest = chars.length - n;
    A.toast(n + '個のセルに割り当てました' + (rest > 0 ? '（文字が' + rest + '字余りました）' : ''), rest > 0);
  }
  function onParamInput(e) {
    var t = e.target, k = t.dataset.pp; if (!k) return;
    if (k === 'thr') { I.P.thr = +t.value; $('#iThrV').textContent = t.value; if (!I.P.auto) scheduleMask(); }
  }
  function onParamChange(e) {
    var t = e.target, k = t.dataset.pp; if (!k) return;
    var P = I.P, v = t.type === 'checkbox' ? t.checked : t.value;
    if (k === 'auto') { P.auto = v; $('#iThr').disabled = v; scheduleMask(); }
    else if (k === 'shade') { P.shade = v; I.normShade = null; scheduleMask(); }
    else if (k === 'invert') { P.invert = v; scheduleMask(); }
    else if (k === 'thr') { P.thr = +v; if (!P.auto) scheduleMask(); }
    else if (k === 'vertical') P.vertical = v === '1';
    else if (k === 'frames' || k === 'overwrite' || k === 'pfit') { P[k] = v; renderCellPanel(); }
    else if (k === 'regMode') { P.regMode = v; renderCellPanel(); }
    else if (k === 'place') { P.place = v; renderCellPanel(); }
    else {
      var n = Number(v); if (!isFinite(n)) return;
      var lim = { merge: [30, 300], cols: [1, 60], rows: [1, 60], mT: [0, 1e5], mB: [0, 1e5], mL: [0, 1e5], mR: [0, 1e5], ref: [50, 3000], smooth: [0.2, 6], corner: [15, 120], speck: [0, 500], pgw: [1, 128], pgwn: [1, 128], pgh: [1, 128], pthr: [5, 95] }[k];
      if (lim) n = Math.max(lim[0], Math.min(lim[1], n));
      P[k] = n; t.value = n; if (k === 'smooth' || k === 'corner' || k === 'speck' || k === 'ref' || k === 'pgw' || k === 'pgwn' || k === 'pgh' || k === 'pthr') renderCellPanel();
    }
  }
  function onCellField(e) {
    var t = e.target, k = t.dataset.cf, c = selCell(); if (!k || !c) return;
    pushUndo();
    if (k === 'char') { c.char = Array.from(t.value.trim())[0] || ''; renderTiles(); updateInfo(); draw(); }
    else if (k === 'adv') c.adv = t.value === '' ? null : Math.max(0, Math.round(Number(t.value)) || 0);
    else if (k === 'sc') c.sc = Math.max(10, Math.min(400, Number(t.value) || 100));
    else c[k] = Number(t.value) || 0;
    renderCellPanel();
  }
  function onKey(e) {
    if (A.view() !== 'image' || document.getElementById('dlg').open) return;
    var tg = e.target; if (tg && (tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT' || (tg.tagName === 'INPUT' && tg.type !== 'checkbox' && tg.type !== 'range'))) return;
    var mod = e.ctrlKey || e.metaKey, k = e.key, kl = k.length === 1 ? k.toLowerCase() : k;
    if (mod && kl === 's') return;
    if (mod && kl === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (mod && kl === 'y') { e.preventDefault(); redo(); return; }
    if (e.code === 'Space') { e.preventDefault(); I.space = true; return; }
    if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); delSel(); return; }
    if (k === 'ArrowRight' || k === 'ArrowLeft' || k === 'ArrowDown' || k === 'ArrowUp') {
      e.preventDefault(); if (!I.cells.length) return;
      var i = -1; I.cells.forEach(function (c, j) { if (c.id === I.sel) i = j; });
      i = Math.max(0, Math.min(I.cells.length - 1, i < 0 ? 0 : i + ((k === 'ArrowRight' || k === 'ArrowDown') ? 1 : -1)));
      I.sel = I.cells[i].id; renderTiles(); renderCellPanel(); draw(); return;
    }
    if (k === '+' || k === '=') zoomAt(1.25); else if (k === '-') zoomAt(1 / 1.25); else if (k === '0') fit();
  }

  /* ================= 公開API ================= */
  function show() {
    if (!built) build();
    requestAnimationFrame(function () { resizeCanvas(); if (I.src) fit(); renderTiles(); renderCellPanel(); updateInfo(); });
  }
  FS.ImageImport = { init: function (app) { A = app; }, show: show, hide: function () { }, reset: function () { }, loadFile: loadFile };
})();

/* ============================================================
 * ===== ファイル: zip-import.js (元 fontstudio-zip-import.js) =====
 * ============================================================ */
;/* Font Studio — zip-import.js : ZIP／画像ファイルの読み込みと、ファイル名による文字の割り当て */
(function () {
  'use strict';
  var FS = window.FS = window.FS || {};
  var esc = FS.esc, hex = FS.hex;
  var A = null;

  /* ================= ZIPの読み取り（外部ライブラリなし） ================= */
  function u16(dv, o) { return dv.getUint16(o, true); }
  function u32(dv, o) { return dv.getUint32(o, true); }
  function decodeName(bytes, flags, extra) {
    // 拡張フィールド 0x7075（Unicodeパス）があれば優先
    if (extra) {
      var dv = new DataView(extra.buffer, extra.byteOffset, extra.byteLength), p = 0;
      while (p + 4 <= extra.length) {
        var id = dv.getUint16(p, true), len = dv.getUint16(p + 2, true);
        if (id === 0x7075 && len > 5) { try { return new TextDecoder('utf-8').decode(extra.subarray(p + 9, p + 4 + len)); } catch (e) { /* 次へ */ } }
        p += 4 + len;
      }
    }
    if (flags & 0x800) return new TextDecoder('utf-8').decode(bytes);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch (e) { try { return new TextDecoder('shift_jis').decode(bytes); } catch (e2) { return new TextDecoder('latin1').decode(bytes); } }
  }
  function parseZip(buf) {
    var u8 = new Uint8Array(buf), dv = new DataView(buf), i, eocd = -1;
    for (i = u8.length - 22; i >= Math.max(0, u8.length - 22 - 65535); i--) if (u32(dv, i) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('ZIPファイルとして読み取れません');
    var total = u16(dv, eocd + 10), cdOff = u32(dv, eocd + 16);
    if (total === 0xFFFF || cdOff === 0xFFFFFFFF) throw new Error('ZIP64形式（4GB超）には対応していません');
    var entries = [], p = cdOff;
    for (i = 0; i < total; i++) {
      if (p + 46 > u8.length || u32(dv, p) !== 0x02014b50) throw new Error('ZIPの目次が壊れています');
      var flags = u16(dv, p + 8), method = u16(dv, p + 10), csize = u32(dv, p + 20), usize = u32(dv, p + 24);
      var nl = u16(dv, p + 28), el = u16(dv, p + 30), cl = u16(dv, p + 32), off = u32(dv, p + 42);
      var nameBytes = u8.subarray(p + 46, p + 46 + nl), extra = u8.subarray(p + 46 + nl, p + 46 + nl + el);
      entries.push({ name: decodeName(nameBytes, flags, extra), flags: flags, method: method, csize: csize, usize: usize, off: off });
      p += 46 + nl + el + cl;
    }
    return entries;
  }
  function extract(buf, e) {
    var u8 = new Uint8Array(buf), dv = new DataView(buf), o = e.off;
    if (u32(dv, o) !== 0x04034b50) return Promise.reject(new Error('ZIP内のデータが壊れています'));
    var start = o + 30 + u16(dv, o + 26) + u16(dv, o + 28), data = u8.subarray(start, start + e.csize);
    if (e.method === 0) return Promise.resolve(data);
    if (e.method !== 8) return Promise.reject(new Error('未対応の圧縮方式です'));
    if (typeof DecompressionStream === 'undefined') return Promise.reject(new Error('このブラウザはZIPの展開に対応していません（新しいChromeが必要です）'));
    var ds = new DecompressionStream('deflate-raw');
    return new Response(new Blob([data]).stream().pipeThrough(ds)).arrayBuffer().then(function (ab) { return new Uint8Array(ab); });
  }
  FS.zip = { parse: parseZip, extract: extract };

  /* ================= ファイル名 → 文字 ================= */
  function cpOk(cp) { return FS.validCp(cp) ? cp : null; }
  function parseName(base, rule) {
    var b = base.normalize('NFC').trim(), m;
    if (!b) return null;
    if (rule === 'first') return cpOk(b.codePointAt(0));
    if (rule !== 'single') {
      m = /^(?:u\+|uni|u|0x|&#x|%u|\\u)\s*([0-9a-f]{4,6});?$/i.exec(b); if (m) return cpOk(parseInt(m[1], 16));
      m = /^&#(\d{2,7});$/.exec(b); if (m) return cpOk(+m[1]);
      m = /^([0-9a-f]{4,6})$/i.exec(b); if (m) return cpOk(parseInt(m[1], 16));
    }
    if (rule === 'code') return null;
    var chars = Array.from(b);
    if (chars.length === 1) return cpOk(chars[0].codePointAt(0));
    if (rule === 'auto') {
      var rest = b.slice(chars[0].length);
      if (/^[\s_\-.(（]\s*\d*\s*[)）]?$/.test(rest)) return cpOk(chars[0].codePointAt(0));
    }
    return null;
  }
  var MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', svg: 'image/svg+xml' };

  /* ================= 状態 ================= */
  var Z = { items: [], view: [], sel: -1, rule: 'auto', auto: true, thr: 128, invert: false, filter: 'all', P: null, busy: false, name: '',
    meta: null, useName: true, useOrigin: false, frameMode: 'auto', frameW: 16, frameH: 16, cx: 0, cy: 0, fr: null, K: 1, KP: null, mag: 100 };
  var built = false, root, grid;
  var $ = function (s) { return root.querySelector(s); };

  function itemChar(it) { return it.cp === null ? '' : String.fromCodePoint(it.cp); }
  function baseOf(it) { return (Z.useName && it.nameBase) ? it.nameBase : it.fileBase; }
  function applyRule() {
    Z.items.forEach(function (it) { if (!it.manual) it.cp = parseName(baseOf(it), Z.rule); });
    refresh();
  }
  function stats() {
    var seen = new Map(), dup = 0, bad = 0, skip = 0, ok = 0;
    Z.items.forEach(function (it) { it.dup = false; });
    Z.items.forEach(function (it) {
      if (it.skip) { skip++; return; }
      if (it.cp === null) { bad++; return; }
      if (seen.has(it.cp)) { dup++; seen.get(it.cp).dup = true; it.dup = true; } else seen.set(it.cp, it);
      ok++;
    });
    return { ok: ok, bad: bad, dup: dup, skip: skip, uniq: seen.size };
  }
  function invalidateFrame() { Z.fr = null; Z.gDone = false; Z.items.forEach(function (it) { it.SC = null; }); }
  function clearSources() { Z.items.forEach(function (it) { it.S = null; it.meas = null; it.SC = null; }); Z.fr = null; Z.gDone = false; }
  function clearMeas() { Z.items.forEach(function (it) { it.meas = null; }); }

  /* ================= 座標（回転中心）でそろえる枠 ================= */
  function eff(it) { return (Z.useOrigin && Z.fr && it.SC) ? it.SC : it.S; }
  function originOf(it) {
    var S = it.S, rs = S.rs || 1;
    var x = it.origin ? it.origin.x : S.W / rs / 2, y = it.origin ? it.origin.y : S.H / rs / 2; // 画像のpx
    return [Math.round(x * rs + Z.cx * Z.K), Math.round(y * rs + Z.cy * Z.K)]; // Z.cx/cy = もともとの中心からのずれ
  }
  function buildFrame() {
    Z.items.forEach(function (it) { it.SC = null; }); Z.fr = null;
    if (!Z.useOrigin) return;
    var list = activeItems().filter(function (it) { return it.S; }); if (!list.length) return;
    var minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    list.forEach(function (it) {
      var o = originOf(it);
      minX = Math.min(minX, -o[0]); minY = Math.min(minY, -o[1]); maxX = Math.max(maxX, -o[0] + it.S.W); maxY = Math.max(maxY, -o[1] + it.S.H);
    });
    if (Z.frameMode === 'manual') { // frameW/H はコスチュームのpx
      var fw = Math.min(2048, Math.round(Z.frameW * Z.K)), fh = Math.min(2048, Math.round(Z.frameH * Z.K));
      minX = -Math.round(Z.frameW / 2 * Z.K); minY = -Math.round(Z.frameH / 2 * Z.K); maxX = minX + fw; maxY = minY + fh;
    }
    var W = maxX - minX, H = maxY - minY; if (W < 1 || H < 1) return;
    Z.fr = { minX: minX, minY: minY, W: W, H: H };
    list.forEach(function (it) {
      var o = originOf(it), S = it.S, m = new Uint8Array(W * H), dx = -o[0] - minX, dy = -o[1] - minY;
      for (var y = 0; y < S.H; y++) {
        var ty = y + dy; if (ty < 0 || ty >= H) continue;
        for (var x = 0; x < S.W; x++) { var tx = x + dx; if (tx >= 0 && tx < W && S.mask[y * S.W + x]) m[ty * W + tx] = 1; }
      }
      it.SC = { W: W, H: H, mask: m, rs: S.rs };
    });
  }
  function cellFor(it) {
    var S = eff(it);
    return { x: 0, y: 0, w: S.W, h: S.H, kind: 'grid', char: itemChar(it), dx: it.dx, dy: it.dy, sc: it.sc, adv: it.adv };
  }

  /* ================= サイズの基準 ================= */
  function measureOf(it) {
    var k = FS.imgproc.cellInk(cellFor(it), eff(it)); if (!k) return null;
    var w = k.x1 - k.x0, h = k.y1 - k.y0, M = Z.P.sizeMetric;
    return { w: w, h: h, v: M === 'w' ? w : (M === 'max' ? Math.max(w, h) : h) };
  }
  function globalMode() { var b = Z.P.sizeBase; return Z.useOrigin || b === 'median' || b === 'max' || b === 'ref'; }
  /* items のサイズ基準を決める。画像の読み込みが足りないときは {pending:true} */
  function scalePlan(items) {
    var P = Z.P, mode = P.sizeBase, m = A.project().metrics, em = m.ascender - m.descender;
    if (!items.length) return { empty: true };
    if (items.some(function (it) { return !it.S; }) || (Z.useOrigin && !Z.fr)) return { pending: true };
    if (mode === 'frame') return { mode: mode, kFor: function (it) { return em / eff(it).H; } };
    if (mode === 'fixed') return { mode: mode, kFor: function () { return P.upp; } };
    var ms = [], ratio = P.ruler === 'ratio';
    items.forEach(function (it) {
      if (it.meas === undefined || it.meas === null) it.meas = measureOf(it);
      if (it.meas) ms.push({ it: it, v: it.meas.v / (ratio ? eff(it).H : 1) });
    });
    if (!ms.length) return { empty: true };
    var R, who = null, vals = ms.map(function (e) { return e.v; });
    if (mode === 'median') R = FS.imgproc.percentile(vals, 0.5);
    else if (mode === 'max') { R = Math.max.apply(null, vals); ms.forEach(function (e) { if (e.v === R) who = e.it; }); }
    else {
      var rc = P.refChar ? P.refChar.codePointAt(0) : null; ms.forEach(function (e) { if (!who && e.it.cp === rc) { who = e.it; R = e.v; } });
      if (!who) return { noref: true };
    }
    if (!(R > 0)) return { empty: true };
    var T = P.ref;
    return { mode: mode, R: R, who: who, ms: ms, kFor: function (it) { return ratio ? (T / R) / eff(it).H : T / R; } };
  }
  function activeItems() { return Z.items.filter(function (it) { return !it.skip && it.cp !== null; }); }
  var loadingP = null;
  function ensureGlobal() {
    if (loadingP) return loadingP;
    loadingP = (async function () {
      await null; // 先に loadingP へ代入されるように、1回待ってから始める
      try {
        var list = activeItems();
        for (var i = 0; i < list.length; i++) {
          if (!list[i].S) { try { await ensureSource(list[i]); } catch (e) { list[i].bad = true; } }
          if (i % 20 === 0) { setStatus('画像を読み込み中… ' + (i + 1) + '/' + list.length); await new Promise(function (r) { setTimeout(r, 0); }); }
        }
        buildFrame(); Z.gDone = true;
      } finally { loadingP = null; setStatus(''); }
    })();
    return loadingP;
  }
  function updateScaleUI() {
    if (!built) return;
    var P = Z.P, mode = P.sizeBase, el = $('#zScale'); if (!el) return;
    var show = function (id, on) { var e = $(id); if (e) e.hidden = !on; };
    var glob = mode === 'median' || mode === 'max' || mode === 'ref';
    show('#zRowRef', glob); show('#zRowChar', mode === 'ref'); show('#zRowUpp', mode === 'fixed'); show('#zRowRuler', glob); show('#zRowMetric', glob);
    var m = A.project().metrics, em = m.ascender - m.descender, txt, fi = $('#zFrameInfo');
    if (Z.frameMode === 'auto' && Z.fr) { $('#zFrameW').value = Math.ceil(Z.fr.W / Z.K); $('#zFrameH').value = Math.ceil(Z.fr.H / Z.K); }
    var plan = items_ready();
    if (fi) fi.textContent = !Z.useOrigin ? '' : (Z.fr ? '座標でそろえた枠: ' + Math.ceil(Z.fr.W / Z.K) + '×' + Math.ceil(Z.fr.H / Z.K) + ' px（コスチュームの原点が枠の中での位置になります）' : (activeItems().length ? '枠を計算しています…' : '文字が割り当てられた画像があると、座標でそろえる枠を計算します'));
    if (plan.pending) {
      if (Z.gDone) txt = '読み込めない画像があるため、基準を計算できません。';
      else {
        txt = '全画像を読み込んで基準を計算しています…';
        if (!loadingP) ensureGlobal().then(function () { updateScaleUI(); paintPreview(); });
      }
    } else if (mode === 'frame') txt = '各画像（座標でそろえた枠）の高さ全体が ' + em + ' units（アセンダー〜ディセンダー）になります。';
    else if (mode === 'fixed') txt = '画像の1ピクセルが ' + P.upp + ' units になります（例: 100px の高さ → ' + Math.round(100 * P.upp) + ' units）。';
    else if (plan.empty) txt = '計算できる画像がありません。';
    else if (plan.noref) txt = '基準にする文字「' + (P.refChar || '') + '」の画像が見つかりません。文字を入力するか、画像を選んで「選択中の画像を基準にする」を押してください。';
    else {
      var ratio = P.ruler === 'ratio', what = { h: '高さ', w: '幅', max: '大きい方の長さ' }[P.sizeMetric];
      var name = plan.mode === 'median' ? '全画像の中央値' : '「' + itemChar(plan.who) + '」';
      var over = 0, big = 0, small = 1e18;
      plan.ms.forEach(function (e) { var inkU = e.v * (ratio ? eff(e.it).H : 1) * plan.kFor(e.it); if (inkU > em) over++; if (inkU > big) big = inkU; if (inkU < small) small = inkU; });
      txt = '基準: ' + name + 'の' + what + (ratio ? '（画像の高さに対する割合 ' + (plan.R * 100).toFixed(1) + '%）' : ' ' + Math.round(plan.R) + 'px') + ' → ' + P.ref + ' units。' +
        (ratio ? '' : '1px ≈ ' + (P.ref / plan.R).toFixed(3) + ' units。') + '\n仕上がり: 最大 ' + Math.round(big) + '／最小 ' + Math.round(small) + ' units' + (over ? '（字の枠 ' + em + ' units を超える字が ' + over + '字）' : '');
    }
    el.textContent = txt;
  }
  function items_ready() { return globalMode() ? scalePlan(activeItems()) : { ready: true }; }

  /* ================= 読み込み ================= */
  function setStatus(t) { var e = $('#zStatus'); if (e) e.textContent = t; }
  function resetItems() { Z.K = 1; Z.KP = null; Z.cx = 0; Z.cy = 0; Z.frameMode = 'auto';
    Z.items.forEach(function (it) { if (it.url) URL.revokeObjectURL(it.url); });
    Z.items = []; Z.sel = -1; Z.meta = null; Z.fr = null;
  }
  function extOf(name) { var d = name.lastIndexOf('.'); return d >= 0 ? name.slice(d + 1).toLowerCase() : ''; }
  function addItem(path, bytes, extra) {
    var base = path.split('/').pop(), ext = extOf(base);
    if (!MIME[ext]) return false;
    // コスチューム名が「.」などでも読み込む。隠しファイル扱いは普通のファイルだけ（「..png」は「.」の画像）
    if ((!extra && /^\./.test(base) && !/^\.\.[a-z]+$/i.test(base)) || /(^|\/)__MACOSX\//.test(path)) return false;
    var blob = new Blob([bytes], { type: MIME[ext] }), dot = base.lastIndexOf('.');
    var it = { path: path, fileBase: dot >= 0 ? base.slice(0, dot) : base, nameBase: null, ext: ext, blob: blob, url: URL.createObjectURL(blob), cp: null, manual: false, skip: false, dup: false, S: null, SC: null,
      dx: 0, dy: 0, sc: Z.mag, adv: null, origin: null };
    if (extra) { it.nameBase = extra.name; it.origin = extra.origin; it.res = extra.res; it.spriteName = extra.sprite; }
    Z.items.push(it); return true;
  }
  /* EditorS（manifest.json）／Scratch（sprite.json・project.json）のコスチューム情報を読む */
  async function readMeta(buf, entries) {
    function byBase(n) { return entries.filter(function (e) { return e.name.split('/').pop().toLowerCase() === n && !/__MACOSX/.test(e.name); })[0]; }
    async function json(e) { var u = await extract(buf, e); return JSON.parse(new TextDecoder('utf-8').decode(u)); }
    var list = [], kind = null, sprite = '';
    var me = byBase('manifest.json'), ms = byBase('sprite.json'), mp = byBase('project.json');
    try {
      if (me) {
        var m = await json(me);
        if (m && Array.isArray(m.costumes)) {
          kind = 'EditorS'; sprite = (m.sprite && m.sprite.name) || '';
          m.costumes.slice().sort(function (a, b) { return (a.index || 0) - (b.index || 0); }).forEach(function (c) {
            list.push({ name: c.name, file: c.file, cx: c.rotationCenterX, cy: c.rotationCenterY, res: c.bitmapResolution, sprite: sprite });
          });
        }
      }
      if (!kind && ms) {
        var sj = await json(ms);
        if (sj && Array.isArray(sj.costumes)) {
          kind = 'sprite3'; sprite = sj.name || '';
          sj.costumes.forEach(function (c) { list.push({ name: c.name, file: c.md5ext || (c.assetId + '.' + c.dataFormat), cx: c.rotationCenterX, cy: c.rotationCenterY, res: c.bitmapResolution, sprite: sprite }); });
        }
      }
      if (!kind && mp) {
        var pj = await json(mp);
        if (pj && Array.isArray(pj.targets)) {
          kind = 'sb3'; sprite = pj.targets.filter(function (t) { return !t.isStage; }).length + '個のスプライト';
          pj.targets.forEach(function (t) { (t.costumes || []).forEach(function (c) { list.push({ name: c.name, file: c.md5ext || (c.assetId + '.' + c.dataFormat), cx: c.rotationCenterX, cy: c.rotationCenterY, res: c.bitmapResolution, sprite: t.name }); }); });
        }
      }
    } catch (e) { return null; }
    return kind && list.length ? { kind: kind, sprite: sprite, list: list } : null;
  }
  async function loadFiles(files) {
    if (Z.busy) return;
    var list = Array.from(files); if (!list.length) return;
    Z.busy = true; resetItems(); var skipped = 0, total = 0, problems = [], metaUsed = false;
    try {
      for (var f = 0; f < list.length; f++) {
        var file = list[f];
        if (/\.(zip|sprite3|sb3)$/i.test(file.name) || file.type === 'application/zip' || file.type === 'application/x-zip-compressed') {
          setStatus(file.name + ' を読んでいます…');
          var buf = await file.arrayBuffer(), entries = parseZip(buf);
          if (entries.length > 30000) throw new Error('ファイル数が多すぎます（3万個まで）');
          var meta = list.length === 1 ? await readMeta(buf, entries) : null;
          var cache = new Map();
          async function bytesOf(e) {
            if (e.usize > 40 * 1024 * 1024) throw new Error('大きすぎます');
            if (e.flags & 1) throw new Error('パスワード付き');
            if (!cache.has(e.name)) { total += e.usize; if (total > 800 * 1024 * 1024) throw new Error('展開後の合計が大きすぎます（800MBまで）'); cache.set(e.name, await extract(buf, e)); }
            return cache.get(e.name);
          }
          if (meta) {
            metaUsed = true; Z.meta = { kind: meta.kind, sprite: meta.sprite, count: meta.list.length };
            for (var i = 0; i < meta.list.length; i++) {
              var c = meta.list[i], fname = String(c.file || '').split('/').pop().toLowerCase();
              var e = entries.filter(function (q) { return q.name.split('/').pop().toLowerCase() === fname && !/__MACOSX/.test(q.name); })[0];
              if (!e) { problems.push((c.name || '?') + '（画像 ' + c.file + ' が見つかりません）'); continue; }
              try {
                addItem(e.name, await bytesOf(e), { name: String(c.name == null ? '' : c.name), origin: (isFinite(c.cx) && isFinite(c.cy) && c.cx !== null && c.cy !== null) ? { x: Number(c.cx), y: Number(c.cy) } : null, res: c.res || 1, sprite: c.sprite });
              } catch (err) { problems.push((c.name || e.name) + '（' + err.message + '）'); }
              if (i % 20 === 0) { setStatus(file.name + ' を展開中… ' + (i + 1) + '/' + meta.list.length); await new Promise(function (r) { setTimeout(r, 0); }); }
            }
          } else {
            for (var j = 0; j < entries.length; j++) {
              var q = entries[j];
              if (/\/$/.test(q.name)) continue;
              if (!MIME[extOf(q.name)]) { skipped++; continue; }
              try { addItem(q.name, await bytesOf(q)); } catch (err) { problems.push(q.name + '（' + err.message + '）'); }
              if (j % 40 === 0) { setStatus(file.name + ' を展開中… ' + (j + 1) + '/' + entries.length); await new Promise(function (r) { setTimeout(r, 0); }); }
            }
          }
          Z.name = file.name;
        } else if (/\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(file.name)) {
          addItem(file.name, new Uint8Array(await file.arrayBuffer())); Z.name = list.length > 1 ? list.length + '個のファイル' : file.name;
        } else skipped++;
      }
      if (!metaUsed) Z.items.sort(function (a, b) { return a.path.localeCompare(b.path, 'ja', { numeric: true }); });
      // コスチューム情報があれば、名前と座標を使う設定を初期値にする
      Z.useName = !!Z.meta; Z.useOrigin = !!Z.meta && Z.items.some(function (it) { return it.origin; });
      syncMetaUI();
      applyRule(); clearSources();
      Z.sel = Z.items.length ? 0 : -1;
      refresh();
      if (!Z.items.length) A.toast('画像ファイル（PNG・JPG・WebP・GIF・BMP・SVG）が見つかりませんでした', true);
      else A.toast(Z.items.length + '個の画像を読み込みました' + (Z.meta ? '（' + ({ EditorS: 'EditorS', sprite3: 'Scratchスプライト', sb3: 'Scratchプロジェクト' }[Z.meta.kind]) + '：コスチューム名と座標を使います）' : '') + (skipped ? '（画像以外 ' + skipped + '個は無視）' : '') + (problems.length ? '／読めなかったもの ' + problems.length + '個' : ''), problems.length > 0);
      if (problems.length) console.warn('読み込めなかったファイル:', problems);
    } catch (err) {
      A.toast('読み込めませんでした: ' + (err && err.message), true);
    } finally { Z.busy = false; setStatus(''); refresh(); }
  }

  /* ================= コスチュームエディターから直接読み込む ================= */
  function costumeAPI() {
    try { var io = window.parent !== window && window.parent.CEIO; return io && io.fontList ? io : null; } catch (e) { return null; }
  }
  function pickCostumes() {
    var io = costumeAPI();
    if (!io) return A.toast('コスチュームと連携するには、EditorSを公開先やローカルサーバーで開き、その中の「Font」から使ってください', true);
    if (Z.busy) return;
    var list = io.fontList();
    if (!list.length) return A.toast('コスチュームがまだありません', true);
    var d = document.createElement('dialog'), cs = getComputedStyle(document.body);
    d.style.cssText = 'width:min(460px,92vw);max-height:80vh;overflow:auto;border-radius:12px;background:' + cs.backgroundColor + ';color:' + cs.color;
    d.innerHTML = '<h3>コスチュームを選ぶ</h3><p class="help">スプライト名のチェックで全部、下のチェックで1個ずつ選べます。コスチューム名が文字になります。</p>' +
      list.map(function (s) {
        return '<fieldset><legend><label><input type="checkbox" data-all> <b>' + esc(s.name) + '</b>（' + s.costumes.length + '個）</label></legend>' +
          s.costumes.map(function (c) { return '<label style="display:block;padding:4px 0"><input type="checkbox" data-s="' + s.i + '" data-c="' + c.j + '"> ' + esc(c.name) + '</label>'; }).join('') + '</fieldset>';
      }).join('') +
      '<div class="row" style="position:sticky;bottom:0;background:inherit;padding:8px 0"><button data-x="ok" class="primary">読み込む</button><button data-x="no">キャンセル</button></div>';
    d.addEventListener('change', function (e) {
      var f = e.target.closest('fieldset'); if (!f) return;
      var boxes = Array.from(f.querySelectorAll('[data-s]')), all = f.querySelector('[data-all]');
      if (e.target === all) boxes.forEach(function (b) { b.checked = all.checked; });
      else { var n = boxes.filter(function (b) { return b.checked; }).length; all.checked = n === boxes.length; all.indeterminate = n > 0 && n < boxes.length; }
    });
    d.addEventListener('click', function (e) {
      var b = e.target.closest('[data-x]'); if (!b) return;
      var picks = Array.from(d.querySelectorAll('[data-s]:checked')).map(function (x) { return [+x.dataset.s, +x.dataset.c]; });
      if (b.dataset.x === 'ok' && !picks.length) return A.toast('コスチュームを選んでください', true);
      d.close();
      if (b.dataset.x === 'ok') loadCostumes(io, picks);
    });
    d.addEventListener('close', function () { d.remove(); });
    document.body.appendChild(d); d.showModal();
  }
  async function loadCostumes(io, picks) {
    Z.busy = true; resetItems(); var sprites = new Set(), failed = 0;
    try {
      for (var i = 0; i < picks.length; i++) {
        setStatus('コスチュームを読み込み中… ' + (i + 1) + '/' + picks.length);
        try {
          var c = await io.fontAsset(picks[i][0], picks[i][1]); sprites.add(c.sprite);
          var safe = function (t) { return String(t).replace(/[\\\/]/g, '_'); };
          addItem(safe(c.sprite) + '/' + (i + 1) + '/' + safe(c.name) + '.' + c.ext, new Uint8Array(c.data), { name: c.name, origin: { x: c.cx, y: c.cy }, res: c.res, sprite: c.sprite });
        } catch (e) { failed++; console.warn(e); }
      }
      Z.meta = { kind: 'EditorS', sprite: sprites.size === 1 ? Array.from(sprites)[0] : '', count: picks.length };
      Z.name = 'コスチュームエディター'; Z.useName = true; Z.useOrigin = true;
      syncMetaUI(); applyRule(); clearSources(); Z.sel = Z.items.length ? 0 : -1;
      A.toast(Z.items.length + '個のコスチュームを読み込みました' + (failed ? '／失敗 ' + failed + '個' : ''), failed > 0);
    } finally { Z.busy = false; setStatus(''); refresh(); }
  }

  /* ================= 画像の二値化 ================= */
  function decode(it) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('画像を開けません: ' + it.path)); };
      img.src = it.url;
    });
  }
  function ensureSource(it) {
    if (it.S) return Promise.resolve(it.S);
    return Promise.all([decode(it), costumeScale()]).then(function (r) {
      var img = r[0];
      var w0 = img.naturalWidth || 512, h0 = img.naturalHeight || 512, sc = Math.min(1, 1200 / Math.max(w0, h0));
      if (it.ext === 'svg' && (!img.naturalWidth || Math.max(w0, h0) < 256)) sc = 512 / Math.max(w0, h0);
      if (it.origin) sc = Z.K / (it.res || 1); // コスチュームは全部同じ倍率（1pxの大きさをそろえる）
      var W = Math.max(1, Math.round(w0 * sc)), H = Math.max(1, Math.round(h0 * sc));
      var c = document.createElement('canvas'); c.width = W; c.height = H;
      var x = c.getContext('2d', { willReadFrequently: true });
      x.imageSmoothingEnabled = false; x.drawImage(img, 0, 0, W, H);
      var d = x.getImageData(0, 0, W, H).data, n = W * H, hasAlpha = false, i;
      for (i = 3; i < d.length; i += 4) if (d[i] < 250) { hasAlpha = true; break; }
      var mask = new Uint8Array(n);
      if (hasAlpha) { for (i = 0; i < n; i++) mask[i] = d[i * 4 + 3] >= 128 ? 1 : 0; }
      else {
        var g = new Uint8Array(n);
        for (i = 0; i < n; i++) g[i] = (d[i * 4] * 299 + d[i * 4 + 1] * 587 + d[i * 4 + 2] * 114) / 1000;
        var thr = Z.auto ? FS.imgproc.otsu(g, n) : Z.thr;
        for (i = 0; i < n; i++) mask[i] = (Z.invert ? g[i] >= thr : g[i] < thr) ? 1 : 0;
      }
      it.S = { W: W, H: H, mask: mask, alpha: hasAlpha, rs: sc };
      return it.S;
    });
  }

  /* 回転中心を持つ画像（コスチューム）の共通倍率 Z.K を、一番大きいものに合わせて決める */
  function costumeScale() {
    if (!Z.KP) Z.KP = Promise.all(Z.items.filter(function (it) { return it.origin; }).map(function (it) {
      return decode(it).then(function (img) { return Math.max(img.naturalWidth, img.naturalHeight) / (it.res || 1); }, function () { return 0; });
    })).then(function (v) {
      var max = v.reduce(function (a, b) { return Math.max(a, b); }, 0);
      Z.K = !max ? 1 : (max <= 256 ? Math.floor(256 / max) : Math.min(1, 1200 / max));
    });
    return Z.KP;
  }

  /* ================= 登録 ================= */
  async function registerAll() {
    if (Z.busy) return;
    var P = A.project(); if (!P) return;
    var byCp = new Map();
    Z.items.forEach(function (it) { if (!it.skip && it.cp !== null) byCp.set(it.cp, it); });
    if (!byCp.size) { A.toast('登録できる画像がありません（文字が割り当てられていません）', true); return; }
    var exist = 0; byCp.forEach(function (it, cp) { var g = P.glyphs[cp]; if (g && g.mode) exist++; });
    if (exist) {
      var ok = await A.ask('既存のグリフを上書き', '登録先のうち ' + exist + '字はすでに描画データがあります。上書きしますか？（上書きしたグリフは「元に戻す」で戻せません）', '上書きして登録', true);
      if (!ok) return;
    }
    Z.busy = true; var m = P.metrics, list = Array.from(byCp.values()), n = 0, miss = [], err = 0;
    try {
      await ensureGlobal();
      var all = activeItems(); all.forEach(function (it) { if (!it.S) err++; });
      var plan = scalePlan(all.filter(function (it) { return it.S; }));
      if (plan.pending) { A.toast('画像の読み込みが終わっていません。もう一度お試しください', true); return; }
      if (plan.noref) { A.toast('基準にする文字の画像が見つかりません。サイズの基準を確認してください', true); return; }
      if (plan.empty) { A.toast('サイズの基準を計算できません（中身のある画像がありません）', true); return; }
      for (var j = 0; j < list.length; j++) {
        var it = list[j]; if (!it.S) continue;
        var Pi = Object.assign({}, Z.P); Pi.kUnits = plan.kFor(it);
        var r = FS.imgproc.build(cellFor(it), eff(it), 1, Pi, m);
        if (!r) { miss.push(it.path); continue; }
        if (FS.imgproc.apply(A, it.cp, r)) n++;
        if (j % 20 === 0) { setStatus('登録中… ' + (j + 1) + '/' + list.length); await new Promise(function (r2) { setTimeout(r2, 0); }); }
      }
      A.markDirty(); A.reload();
      A.toast(n + '字を' + (Z.P.regMode === 'pixel' ? 'ピクセル' : 'ベクター') + 'のグリフとして登録しました' + (miss.length ? '／中身が空で登録できなかった画像 ' + miss.length + '個' : '') + (err ? '／読めない画像 ' + err + '個' : ''), miss.length > 0 || err > 0);
      if (miss.length) console.warn('空の画像:', miss);
    } catch (e) { A.toast('登録中にエラー: ' + (e && e.message), true); }
    finally { Z.busy = false; setStatus(''); refresh(); }
  }

  /* ================= 表示 ================= */
  function visibleItems() {
    return Z.items.filter(function (it) {
      if (Z.filter === 'bad') return !it.skip && it.cp === null;
      if (Z.filter === 'dup') return it.dup && !it.skip;
      if (Z.filter === 'skip') return it.skip;
      return true;
    });
  }
  function tileHTML(it, x, y) {
    var cls = 'ztile' + (Z.items[Z.sel] === it ? ' sel' : '') + (it.cp === null && !it.skip ? ' bad' : '') + (it.dup && !it.skip ? ' dup' : '') + (it.skip ? ' skip' : '');
    return '<div class="' + cls + '" data-i="' + Z.items.indexOf(it) + '" style="transform:translate(' + x + 'px,' + y + 'px)" title="' + esc(it.path + (it.nameBase ? '（' + it.nameBase + '）' : '')) + '">' +
      '<img src="' + it.url + '" alt="" loading="lazy" draggable="false" style="image-rendering:pixelated"><div class="zch">' + (it.cp === null ? '？' : esc(itemChar(it))) + '</div><div class="zn">' + esc(it.nameBase || it.fileBase) + '</div></div>';
  }
  function refresh() {
    if (!built) return;
    var st = stats(); Z.view = visibleItems();
    $('#zNote').textContent = Z.items.length ? (Z.name + '：' + Z.items.length + '個の画像　登録できる ' + st.uniq + '字／未認識 ' + st.bad + '個／重複 ' + st.dup + '個／除外 ' + st.skip + '個') : 'ZIP（画像のZIP・EditorSのコスチュームZIP・Scratchのsprite3/sb3）または画像ファイルを読み込んでください。ファイル名（例: あ.png ／ U+3042.png ／ 3042.png）またはコスチューム名から文字を決めます。';
    grid.setItems(Z.view, true);
    var rb = $('[data-za=reg]'); rb.textContent = '登録する（' + st.uniq + '字）'; rb.disabled = !st.uniq || Z.busy;
    $('[data-za=skipbad]').disabled = !st.bad;
    invalidateFrame(); clearMeas(); syncMetaUI(); updateScaleUI(); renderSel();
  }
  function syncMetaUI() {
    if (!built) return;
    var has = !!Z.meta, info = $('#zMeta');
    info.textContent = has ? ({ EditorS: 'EditorSのコスチュームZIP', sprite3: 'Scratchのスプライト（sprite3）', sb3: 'Scratchのプロジェクト（sb3）' }[Z.meta.kind]) + '：' + (Z.meta.sprite ? '「' + Z.meta.sprite + '」 ' : '') + Z.meta.count + '個のコスチューム。' : 'コスチューム情報（manifest.json／sprite.json）のないZIPです。';
    $('#zUseName').disabled = !has; $('#zUseOrigin').disabled = !has; $('#zUseName').checked = Z.useName; $('#zUseOrigin').checked = Z.useOrigin;
    $('#zFrameMode').value = Z.frameMode; $('#zFrameW').value = Z.frameW; $('#zFrameH').value = Z.frameH;
    $('#zFrameRow').hidden = !Z.useOrigin; $('#zCx').value = Z.cx; $('#zCy').value = Z.cy;
    $('#zFrameModeWrap').hidden = !Z.useOrigin;
  }
  function renderSel() {
    var it = Z.items[Z.sel], el = $('#zSel');
    if (!it) { el.innerHTML = '<p class="help">画像を選ぶと、文字の修正や位置の調整ができます。</p>'; paintPreview(); return; }
    el.innerHTML = '<p class="help" style="word-break:break-all">' + esc(it.path) + (it.nameBase ? '<br>コスチューム名: ' + esc(it.nameBase) : '') + (it.origin ? '<br>回転中心 X ' + it.origin.x + ' ／ Y ' + it.origin.y + (it.res && it.res !== 1 ? '（解像度 ' + it.res + '）' : '') : '') + '</p>' +
      '<div class="fld"><label><span>文字（直接入力で修正）</span><input type="text" data-sf="char" maxlength="4" value="' + esc(itemChar(it)) + '"></label>' +
      '<label><span>コードポイント</span><input type="text" data-sf="code" value="' + (it.cp === null ? '' : 'U+' + hex(it.cp)) + '"></label>' +
      '<label><span>拡大率（%）</span><input type="number" data-sf="sc" min="10" max="400" value="' + Math.round(it.sc) + '"></label>' +
      '<label><span>横ずれ（units）</span><input type="number" data-sf="dx" value="' + Math.round(it.dx) + '"></label>' +
      '<label><span>縦ずれ（units）</span><input type="number" data-sf="dy" value="' + Math.round(it.dy) + '"></label>' +
      '<label><span>文字幅（空欄＝自動）</span><input type="number" data-sf="adv" min="0" value="' + (it.adv == null ? '' : it.adv) + '"></label></div>' +
      '<label class="chk"><input type="checkbox" data-sf="skip"' + (it.skip ? ' checked' : '') + '> この画像は取り込まない</label>';
    paintPreview();
  }
  var pvToken = 0;
  function paintPreview() {
    var cvp = $('#zPv'); if (!cvp) return;
    var it = Z.items[Z.sel], dpr = window.devicePixelRatio || 1, W = 240, H = 240, ctx = cvp.getContext('2d'), tok = ++pvToken;
    cvp.style.width = W + 'px'; cvp.style.height = H + 'px'; cvp.width = W * dpr; cvp.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    var P = A.project(); if (!P) return; var m = P.metrics, cs = getComputedStyle(document.documentElement);
    var line = cs.getPropertyValue('--line').trim(), guide = cs.getPropertyValue('--guide').trim(), ink = cs.getPropertyValue('--ink').trim(), muted = cs.getPropertyValue('--muted').trim(), accent = cs.getPropertyValue('--accent').trim();
    var s = (H - 30) / (m.ascender - m.descender), oy = 15 + m.ascender * s, ox = 20;
    ctx.strokeStyle = line; ctx.strokeRect(ox + .5, 15.5, m.upm * s * 0.9, (m.ascender - m.descender) * s);
    ctx.strokeStyle = guide; ctx.beginPath(); ctx.moveTo(0, Math.round(oy) + .5); ctx.lineTo(W, Math.round(oy) + .5); ctx.stroke();
    if (!it || it.cp === null || it.skip) return;
    ensureSource(it).then(function () {
      if (tok !== pvToken) return;
      var plan = globalMode() ? scalePlan(activeItems()) : scalePlan([it]);
      if (plan.pending) { ctx.fillStyle = muted; ctx.fillText('基準を計算しています…', 10, 30); updateScaleUI(); return; }
      if (plan.noref || plan.empty) { ctx.fillStyle = muted; ctx.fillText('サイズの基準を決められません', 10, 30); return; }
      var c = cellFor(it), Pi = Object.assign({}, Z.P); Pi.kUnits = plan.kFor(it);
      var r = FS.imgproc.build(c, eff(it), 1, Pi, m);
      if (!r) { ctx.fillStyle = muted; ctx.fillText('中身がありません（しきい値を調整してください）', 10, 30); return; }
      var outline = r.kind === 'pixel' ? FS.pixel.outline(r.data) : FS.vector.outline({ layers: [{ visible: true, paths: r.paths }] });
      ctx.strokeStyle = accent; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(ox + r.advance * s + .5, 0); ctx.lineTo(ox + r.advance * s + .5, H); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = ink; FS.pixel.drawOutline(ctx, outline, ox, oy, s);
      ctx.fillStyle = muted; ctx.font = '11px sans-serif'; ctx.fillText('文字幅 ' + r.advance + (r.kind === 'pixel' ? '／' + r.data.w + '×' + r.data.h + 'ドット' : ''), ox, H - 3);
    }).catch(function () { ctx.fillStyle = muted; ctx.fillText('画像を開けません', 10, 30); });
  }

  /* ================= 組み立て ================= */
  function build() {
    root = document.getElementById('v-zip'); var P = Z.P;
    root.innerHTML =
      '<div class="zwrap"><div class="gmain">' +
      '<div class="gbar"><button data-za="open" class="primary">ZIP・画像を選ぶ</button><button data-za="costume" class="primary">コスチュームから選ぶ</button><label>読み込み倍率（%） <input type="number" id="zMag" min="10" max="400" step="5" value="100" style="width:6em"></label><input type="file" id="zFile" accept=".zip,.sprite3,.sb3,application/zip,image/*" multiple hidden>' +
      '<select id="zFilter" aria-label="表示"><option value="all">すべて表示</option><option value="bad">未認識のみ</option><option value="dup">重複のみ</option><option value="skip">除外のみ</option></select>' +
      '<button data-za="skipbad" title="文字が決まらない画像をすべて取り込み対象から外す">未認識を除外</button><button data-za="clear">すべて消す</button><span id="zStatus" class="edinfo"></span></div>' +
      '<div id="zNote" class="gnote"></div>' +
      '<div id="zScroll" class="vscroll" tabindex="0"><div class="vspacer"></div><div class="vlayer"></div></div></div>' +
      '<aside class="gpanel">' +
      '<h3>1. 文字の読み取り</h3>' +
      '<label><span>ファイル名のルール</span><select id="zRule"><option value="auto">自動（1文字／U+3042／3042／あ_2 など）</option><option value="single">1文字のファイル名だけ</option><option value="code">コードポイントだけ（U+3042・3042）</option><option value="first">ファイル名の先頭の1文字</option></select></label>' +
      '<p id="zMeta" class="help"></p>' +
      '<label class="chk"><input type="checkbox" id="zUseName" disabled> コスチューム名を文字として読む（ファイル名の代わり）</label>' +
      '<label class="chk"><input type="checkbox" id="zUseOrigin" disabled> X・Y座標（回転中心）で位置をそろえる</label>' +
      '<div class="fld" id="zFrameModeWrap"><label><span>そろえる枠の決め方</span><select id="zFrameMode"><option value="auto">全画像の範囲（自動）</option><option value="manual">大きさを指定</option></select></label>' +
      '<div id="zFrameRow" class="fld" style="grid-column:1/-1"><label><span>読み込む幅(px)</span><input type="number" id="zFrameW" min="1" max="1024" value="16"></label><label><span>読み込む高さ(px)</span><input type="number" id="zFrameH" min="1" max="1024" value="16"></label><label><span>中心 X（もとの中心から・右が＋）</span><input type="number" id="zCx" step="1" value="0"></label><label><span>中心 Y（もとの中心から・下が＋）</span><input type="number" id="zCy" step="1" value="0"></label><div class="row"><button data-za="center">コスチュームの中心に戻す</button></div></div></div>' +
      '<p id="zFrameInfo" class="help"></p>' +
      '<p class="help">読み取れない名前は「？」と赤枠で表示されます。選んで文字を入力するか、下で順番に割り当てられます。</p>' +
      '<textarea id="zAssign" placeholder="例: あいうえお…（画像の並び順に1文字ずつ割り当てます）"></textarea>' +
      '<div class="row"><button data-za="assign">先頭から割り当て</button><button data-za="assignsel">選択中から</button></div>' +
      '<h3>2. 二値化（黒い部分を字として使う）</h3>' +
      '<label class="chk"><input type="checkbox" id="zAuto" checked> しきい値を自動で決める</label>' +
      '<label><span>しきい値 <b id="zThrV">128</b></span><input type="range" id="zThr" min="1" max="254" value="128" disabled></label>' +
      '<label class="chk"><input type="checkbox" id="zInv"> 白い文字（暗い背景）の画像</label>' +
      '<p class="help">透明部分のあるPNGは、不透明な部分を字として使います。</p>' +
      '<h3>3. 登録方式</h3>' +
      '<label><span>登録方式</span><select data-zp="regMode"><option value="vector">ベクター（輪郭をなぞる）</option><option value="pixel">ピクセル（ドットに変換）</option></select></label>' +
      '<label class="chk"><input type="checkbox" data-zp="pfit" checked> 元のドット数のまま取り込む（128px以下・推奨）</label>' +
      '<label><span>ドット絵が拡大されている場合</span><select data-zp="pblock"><option value="off">そのまま（1px＝1ドット）</option><option value="auto">拡大を自動で判定して元に戻す</option><option value="2">2×2pxを1ドットにする</option><option value="3">3×3pxを1ドットにする</option><option value="4">4×4pxを1ドットにする</option><option value="8">8×8pxを1ドットにする</option></select></label>' +
      '<div class="fld"><label><span>ピクセル: 全角の幅</span><input type="number" data-zp="pgw" min="1" max="128" value="' + P.pgw + '"></label><label><span>ピクセル: 半角の幅</span><input type="number" data-zp="pgwn" min="1" max="128" value="' + P.pgwn + '"></label>' +
      '<label><span>ピクセル: 高さ</span><input type="number" data-zp="pgh" min="1" max="128" value="' + P.pgh + '"></label><label><span>ドットにする濃さ（%）</span><input type="number" data-zp="pthr" min="5" max="95" value="' + P.pthr + '"></label></div>' +
      '<p class="help">「元のドット数のまま」を外すと、上の幅・高さの格子に作り直します（線の太さが変わることがあります）。</p>' +
      '<h3>4. 文字のサイズの基準</h3>' +
      '<label><span>サイズの決め方（全体に共通）</span><select data-zp="sizeBase"><option value="frame">画像全体を字の枠に合わせる（画像の高さ＝字の高さ）</option><option value="median">全画像の中央値を基準にそろえる</option><option value="max">いちばん大きい字を基準にそろえる</option><option value="ref">指定した文字を基準にそろえる</option><option value="fixed">画像の1pxを固定のunitsにする</option></select></label>' +
      '<div class="fld"><label id="zRowRef"><span>基準の大きさ（units）</span><input type="number" data-zp="ref" min="50" max="3000" value="' + P.ref + '"></label>' +
      '<label id="zRowRuler"><span>ものさし</span><select data-zp="ruler"><option value="px">ピクセル数（同じ縮尺の素材）</option><option value="ratio">画像の高さに対する割合（大きさが違う素材）</option></select></label>' +
      '<label id="zRowMetric"><span>測る長さ</span><select data-zp="sizeMetric"><option value="h">字の高さ</option><option value="w">字の幅</option><option value="max">高さと幅の大きい方</option></select></label>' +
      '<label id="zRowUpp"><span>1pxあたりのunits</span><input type="number" data-zp="upp" min="0.01" max="1000" step="0.01" value="' + P.upp + '"></label></div>' +
      '<div id="zRowChar"><label><span>基準にする文字</span><input type="text" data-zp="refChar" maxlength="2" value="' + esc(P.refChar) + '"></label><div class="row"><button data-za="setref">選択中の画像を基準にする</button></div></div>' +
      '<p id="zScale" class="help" style="white-space:pre-line"></p>' +
      '<h3>5. 位置・輪郭</h3>' +
      '<div class="fld"><label><span>配置方式（位置）</span><select data-zp="place"><option value="auto">自動（画像の枠の位置のまま）</option><option value="center">字の中央に揃える</option><option value="base">ベースラインに揃える</option></select></label>' +
      '<label><span>滑らかさ（px）</span><input type="number" data-zp="smooth" min="0.2" max="6" step="0.1" value="' + P.smooth + '"></label><label><span>角とみなす角度（度）</span><input type="number" data-zp="corner" min="15" max="120" value="' + P.corner + '"></label></div>' +
      '<h3>選択中の画像</h3><div id="zSel"></div><canvas id="zPv" class="ipv"></canvas>' +
      '<div class="stack"><button data-za="reg" class="primary">登録する</button></div>' +
      '<p class="help">登録するとグリフになります（ベクター方式はベクターエディター、ピクセル方式はピクセルエディターで手直しできます）。同じ文字が複数ある場合は、並びの最後の画像を使います。</p>' +
      '</aside></div>';
    var sc = $('#zScroll');
    grid = new FS.VGrid(sc, tileHTML); grid.cw = 116; grid.ch = 138;
    sc.querySelector('.vlayer').addEventListener('click', function (e) {
      var t = e.target.closest('.ztile'); if (!t) return;
      Z.sel = +t.dataset.i; grid.invalidate(); renderSel();
    });
    $('#zFile').addEventListener('change', function (e) { var f = e.target.files; loadFiles(f); e.target.value = ''; });
    $('#zFilter').addEventListener('change', function (e) { Z.filter = e.target.value; refresh(); });
    $('#zRule').addEventListener('change', function (e) { Z.rule = e.target.value; applyRule(); });
    $('#zUseName').addEventListener('change', function (e) { Z.useName = e.target.checked; applyRule(); });
    $('#zUseOrigin').addEventListener('change', function (e) { Z.useOrigin = e.target.checked; refresh(); paintPreview(); });
    $('#zFrameMode').addEventListener('change', function (e) { Z.frameMode = e.target.value; refresh(); paintPreview(); });
    // 倍率は読み込み済みの画像すべてと、このあと読み込む画像に使う
    $('#zMag').addEventListener('change', function (e) {
      Z.mag = Math.max(10, Math.min(400, Math.round(Number(e.target.value)) || 100)); e.target.value = Z.mag;
      Z.items.forEach(function (it) { it.sc = Z.mag; }); grid.invalidate(); refresh(); paintPreview();
    });
    // 大きさや中心を変えたら「大きさを指定」にする（それまでの自動の大きさを引き継ぐ）
    async function toManual() {
      if (Z.frameMode !== 'manual') {
        // 自動の枠がまだ無いとき（文字が未割り当て）は、選択中の画像の大きさを使う
        var size = Z.fr && { W: Math.ceil(Z.fr.W / Z.K), H: Math.ceil(Z.fr.H / Z.K) };
        if (!size && Z.items[Z.sel]) { try { var img = await decode(Z.items[Z.sel]); size = { W: Math.min(1024, Math.ceil(img.naturalWidth / (Z.items[Z.sel].res || 1))), H: Math.min(1024, Math.ceil(img.naturalHeight / (Z.items[Z.sel].res || 1))) }; } catch (err) {} }
        if (size) { Z.frameW = size.W; Z.frameH = size.H; }
        Z.frameMode = 'manual';
      }
    }
    ['zFrameW', 'zFrameH', 'zCx', 'zCy'].forEach(function (id) {
      $('#' + id).addEventListener('change', async function (e) {
        var v = Math.round(Number(e.target.value)) || 0;
        await toManual();
        if (id === 'zCx') Z.cx = Math.max(-2048, Math.min(2048, v));
        else if (id === 'zCy') Z.cy = Math.max(-2048, Math.min(2048, v));
        else Z[id === 'zFrameW' ? 'frameW' : 'frameH'] = Math.max(1, Math.min(1024, v || 16));
        refresh(); paintPreview();
      });
    });
    $('#zAuto').addEventListener('change', function (e) { Z.auto = e.target.checked; $('#zThr').disabled = Z.auto; clearSources(); updateScaleUI(); paintPreview(); });
    $('#zThr').addEventListener('input', function (e) { Z.thr = +e.target.value; $('#zThrV').textContent = e.target.value; });
    $('#zThr').addEventListener('change', function () { clearSources(); updateScaleUI(); paintPreview(); });
    $('#zInv').addEventListener('change', function (e) { Z.invert = e.target.checked; clearSources(); updateScaleUI(); paintPreview(); });
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-za]'); if (!b || b.disabled) return; var a = b.dataset.za;
      if (a === 'open') $('#zFile').click();
      else if (a === 'costume') pickCostumes();
      else if (a === 'center') { Z.cx = 0; Z.cy = 0; refresh(); paintPreview(); }
      else if (a === 'setref') { var cur = Z.items[Z.sel]; if (!cur || cur.cp === null) { A.toast('文字が決まっている画像を選んでください', true); return; } Z.P.refChar = itemChar(cur); root.querySelector('[data-zp=refChar]').value = Z.P.refChar; updateScaleUI(); paintPreview(); }
      else if (a === 'reg') registerAll();
      else if (a === 'assign' || a === 'assignsel') assignOrder(a === 'assignsel');
      else if (a === 'skipbad') { Z.items.forEach(function (it) { if (it.cp === null) it.skip = true; }); refresh(); }
      else if (a === 'clear') { resetItems(); Z.name = ''; Z.useName = true; Z.useOrigin = false; refresh(); }
    });
    root.querySelector('.gpanel').addEventListener('change', onPanelChange);
    ['dragenter', 'dragover'].forEach(function (n) { root.addEventListener(n, function (e) { e.preventDefault(); root.classList.add('drop'); }); });
    ['dragleave', 'drop'].forEach(function (n) { root.addEventListener(n, function (e) { e.preventDefault(); root.classList.remove('drop'); }); });
    root.addEventListener('drop', function (e) { if (e.dataTransfer && e.dataTransfer.files.length) loadFiles(e.dataTransfer.files); });
    document.addEventListener('keydown', onKey);
    new MutationObserver(function () { paintPreview(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    built = true;
  }
  function assignOrder(fromSel) {
    if (!Z.items.length) { A.toast('先に画像を読み込んでください', true); return; }
    var chars = Array.from($('#zAssign').value).filter(function (ch) { return !/\s/.test(ch) && FS.validCp(ch.codePointAt(0)); });
    if (!chars.length) { A.toast('割り当てる文字を入力してください', true); return; }
    var start = fromSel && Z.sel >= 0 ? Z.sel : 0, n = 0;
    for (var i = 0; i < chars.length && start + i < Z.items.length; i++) { var it = Z.items[start + i]; it.cp = chars[i].codePointAt(0); it.manual = true; n++; }
    refresh(); A.toast(n + '個の画像に割り当てました' + (chars.length > n ? '（文字が' + (chars.length - n) + '字余りました）' : ''), chars.length > n);
  }
  function onPanelChange(e) {
    var t = e.target, it = Z.items[Z.sel];
    if (t.dataset.zp) {
      var k = t.dataset.zp, P = Z.P;
      if (k === 'refChar') { P.refChar = Array.from(t.value.trim())[0] || ''; t.value = P.refChar; updateScaleUI(); paintPreview(); return; }
      if (t.type === 'checkbox') P[k] = t.checked;
      else if (t.tagName === 'SELECT') { P[k] = t.value; if (k === 'sizeBase' || k === 'ruler' || k === 'sizeMetric') { clearMeas(); updateScaleUI(); } }
      else {
        var lim = { pgw: [1, 128], pgwn: [1, 128], pgh: [1, 128], pthr: [5, 95], ref: [50, 3000], smooth: [0.2, 6], corner: [15, 120], upp: [0.01, 1000] }[k], n = Number(t.value);
        if (!isFinite(n)) return; n = Math.max(lim[0], Math.min(lim[1], n)); P[k] = n; t.value = n;
        if (k === 'ref' || k === 'upp') updateScaleUI();
      }
      paintPreview(); return;
    }
    if (!t.dataset.sf || !it) return;
    var f = t.dataset.sf;
    if (f === 'char') { var ch = Array.from(t.value.trim())[0]; it.cp = ch ? cpOk(ch.codePointAt(0)) : null; it.manual = true; refresh(); }
    else if (f === 'code') {
      var m = /^(?:u\+|0x)?([0-9a-f]{1,6})$/i.exec(t.value.trim()); it.cp = m ? cpOk(parseInt(m[1], 16)) : null; it.manual = true; refresh();
    }
    else if (f === 'skip') { it.skip = t.checked; refresh(); }
    else if (f === 'adv') { it.adv = t.value === '' ? null : Math.max(0, Math.round(Number(t.value)) || 0); paintPreview(); }
    else if (f === 'sc') { it.sc = Math.max(10, Math.min(400, Number(t.value) || 100)); paintPreview(); }
    else { it[f] = Number(t.value) || 0; paintPreview(); }
    if (f !== 'skip') grid.invalidate();
  }
  function onKey(e) {
    if (A.view() !== 'zip' || document.getElementById('dlg').open) return;
    var tg = e.target; if (tg && (tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT' || (tg.tagName === 'INPUT' && tg.type !== 'checkbox' && tg.type !== 'range'))) return;
    var k = e.key, it = Z.items[Z.sel];
    if ((k === 'Delete' || k === 'Backspace') && it) { e.preventDefault(); it.skip = !it.skip; refresh(); return; }
    var d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -grid.cols(), ArrowDown: grid.cols() }[k];
    if (d && Z.view.length) {
      e.preventDefault();
      var cur = Z.view.indexOf(it), i = Math.max(0, Math.min(Z.view.length - 1, cur < 0 ? 0 : cur + d));
      Z.sel = Z.items.indexOf(Z.view[i]); grid.scrollToIndex(i); grid.invalidate(); renderSel();
    }
  }

  function show() {
    if (!Z.P) { Z.P = FS.imgproc.defaults(); Object.assign(Z.P, { sizeBase: 'frame', sizeMetric: 'h', ruler: 'px', refChar: '', upp: 1, pfit: true, pblock: 'off' }); }
    if (!built) build();
    var P = Z.P; ['regMode', 'sizeBase', 'sizeMetric', 'ruler', 'place', 'pblock'].forEach(function (k) { root.querySelectorAll('[data-zp="' + k + '"]').forEach(function (s) { s.value = P[k]; }); });
    root.querySelectorAll('[data-zp="pfit"]').forEach(function (s) { s.checked = !!P.pfit; });
    requestAnimationFrame(function () { refresh(); });
  }
  FS.ZipImport = {
    init: function (app) { A = app; }, show: show, hide: function () { }, reset: function () { },
    _parseName: parseName, _Z: Z
  };
})();

/* ============================================================
 * ===== ファイル: preview.js (元 fontstudio-preview.js) =====
 * ============================================================ */
;/* Font Studio — preview.js : Phase 5 文章プレビュー／カーニング／合字／グリフ置換 */
(function () {
  'use strict';
  var FS = window.FS = window.FS || {};
  var esc = FS.esc, hex = FS.hex;
  var A = null;

  var SAMPLES = {
    ja: 'いろはにほへと ちりぬるを\nわかよたれそ つねならむ\nうゐのおくやま けふこえて\nあさきゆめみし ゑひもせす',
    ja2: '吾輩は猫である。名前はまだ無い。\nどこで生れたかとんと見当がつかぬ。',
    en: 'The quick brown fox jumps over the lazy dog.\nABCDEFGHIJKLMNOPQRSTUVWXYZ\nabcdefghijklmnopqrstuvwxyz\n0123456789 !?&@#%()[]{}',
    kana: 'あいうえお かきくけこ さしすせそ たちつてと なにぬねの\nはひふへほ まみむめも やゆよ らりるれろ わをん\nがぎぐげご ざじずぜぞ だぢづでど ばびぶべぼ ぱぴぷぺぽ'
  };
  var FEATURES = [['calt', '標準（calt）'], ['ss01', 'ss01'], ['ss02', 'ss02'], ['ss03', 'ss03'], ['salt', 'salt']];
  var DEF = { text: SAMPLES.ja, size: 48, lh: 120, ls: 0, bg: '#ffffff', fg: '#111111', mono: false, wrap: true, guides: false, missing: true, kern: true, liga: true, feats: {}, multi: false, sizes: [12, 16, 24, 32, 48, 72], gaps: {}, gapOn: true, gapAll: false };

  var GAPCOL = '#f08a00';
  var V = { built: false, mode: 'kern', gsel: null, cl: [], sel: null, hits: [], drag: null, missing: [], kproj: null, kver: 0, kmap: null, msel: null, kfilter: '' };
  var root, cv, wrap, raf = 0, pathCache = new WeakMap();
  var $ = function (s) { return root.querySelector(s); };

  function P() { return A.project(); }
  function S() {
    var p = P(); if (!p.settings.preview) p.settings.preview = JSON.parse(JSON.stringify(DEF));
    var s = p.settings.preview; Object.keys(DEF).forEach(function (k) { if (s[k] === undefined) s[k] = JSON.parse(JSON.stringify(DEF[k])); });
    return s;
  }
  function dirty() { A.markDirty(); }
  function cpOf(str) { var a = Array.from(str || ''); return a.length ? a[0].codePointAt(0) : null; }
  function parseCp(t) {
    t = (t || '').trim(); if (!t) return null;
    var m = /^(?:u\+|0x)([0-9a-f]{1,6})$/i.exec(t); if (m) return FS.validCp(parseInt(m[1], 16)) ? parseInt(m[1], 16) : null;
    var a = Array.from(t); return a.length === 1 && FS.validCp(a[0].codePointAt(0)) ? a[0].codePointAt(0) : null;
  }
  function chr(cp) { return String.fromCodePoint(cp); }

  /* ---- 輪郭 → Path2D（フォント単位） ---- */
  function pathOf(outline) {
    var p = pathCache.get(outline);
    if (p) return p;
    p = new Path2D();
    outline.forEach(function (c) {
      var N = c.nodes, n = N.length; if (!n) return;
      p.moveTo(N[0].x, N[0].y);
      var segs = c.closed ? n : n - 1;
      for (var i = 0; i < segs; i++) {
        var a = N[i], b = N[(i + 1) % n];
        if (a.ox != null || b.ix != null) p.bezierCurveTo(a.ox != null ? a.ox : a.x, a.oy != null ? a.oy : a.y, b.ix != null ? b.ix : b.x, b.iy != null ? b.iy : b.y, b.x, b.y);
        else if (!(c.closed && i === n - 1)) p.lineTo(b.x, b.y);
      }
      if (c.closed) p.closePath();
    });
    pathCache.set(outline, p); return p;
  }

  /* ---- カーニング ---- */
  function km() {
    var p = P();
    if (V.kproj !== p || V.kv !== V.kver) {
      V.kmap = new Map(); V.kproj = p; V.kv = V.kver;
      p.kerning.forEach(function (k) { V.kmap.set(k.left * 0x200000 + k.right, k.value); });
    }
    return V.kmap;
  }
  function kernOf(l, r) { return km().get(l * 0x200000 + r) || 0; }
  function setKern(l, r, v) {
    var K = P().kerning, i;
    for (i = 0; i < K.length; i++) if (K[i].left === l && K[i].right === r) break;
    v = Math.round(v);
    if (!v) { if (i < K.length) K.splice(i, 1); }
    else if (i < K.length) K[i].value = v; else K.push({ left: l, right: r, value: v });
    V.kver++; dirty();
  }

  /* ---- 文字列 → グリフ列（合字・グリフ置換） ---- */
  function shape(text, s) {
    var p = P(), cps = Array.from(text.replace(/\r/g, '')).map(function (c) { return c.codePointAt(0); });
    var ligs = (p.ligatures || []).filter(function (l) { return l.seq && l.seq.length > 1; }).sort(function (a, b) { return b.seq.length - a.seq.length; });
    var out = [], i = 0, j;
    while (i < cps.length) {
      var cp = cps[i];
      if (cp === 10) { out.push({ g: 10, nl: true, s: i, n: 1 }); i++; continue; }
      var hit = null;
      if (s.liga) for (var k = 0; k < ligs.length && !hit; k++) {
        var seq = ligs[k].seq, ok = i + seq.length <= cps.length;
        for (j = 0; ok && j < seq.length; j++) if (cps[i + j] !== seq[j]) ok = false;
        if (ok) hit = ligs[k];
      }
      if (hit) { out.push({ g: hit.glyph, s: i, n: hit.seq.length, lig: true }); i += hit.seq.length; }
      else { out.push({ g: cp, s: i, n: 1 }); i++; }
    }
    var sub = new Map();
    (p.substitutions || []).forEach(function (r) {
      var on = s.feats[r.feature] === undefined ? r.feature === 'calt' : s.feats[r.feature];
      if (on) sub.set(r.from, r.to);
    });
    out.forEach(function (c) { if (!c.nl && sub.has(c.g)) { c.g0 = c.g; c.g = sub.get(c.g); c.sub = true; } });
    return out;
  }
  function advOf(c) {
    var g = P().glyphs[c.g];
    if (g) return g.advance;
    var m = P().metrics; return c.g >= 0x3000 ? m.upm : Math.round(m.upm * 0.5);
  }
  function glyphState(cp) {
    var g = P().glyphs[cp];
    if (!g) return 'none';
    if (!g.outline || !g.outline.length) return /^\s$/.test(chr(cp)) ? 'ok' : 'empty';
    return 'ok';
  }
  function isWordCh(c) { return c.g < 128 && /[A-Za-z0-9]/.test(chr(c.g)); }

  /* ---- レイアウト（フォント単位） ---- */
  function layout(cl, maxW, s) {
    var lines = [], i = 0, ls = s.ls, gaps = s.gapOn !== false ? s.gaps : null;
    while (i <= cl.length) {
      var items = [], pen = 0, prev = null, lastBreak = -1, j = i, endNl = false, wrapped = false;
      for (; j < cl.length; j++) {
        var c = cl[j];
        if (c.nl) { endNl = true; break; }
        var adv = advOf(c), k = (s.kern && prev) ? kernOf(prev.g, c.g) : 0, gx = (gaps && prev) ? (gaps[prev.s + prev.n - 1] || 0) : 0, x = pen + k + gx;
        if (s.wrap && maxW > 0 && items.length > 0 && x + adv > maxW) {
          if (isWordCh(c) && lastBreak >= 0) { items.length = lastBreak + 1; j = i + lastBreak + 1; }
          wrapped = true; break;
        }
        items.push({ c: c, x: x, adv: adv, kern: k, gap: gx }); pen = x + adv + ls; prev = c;
        if (!isWordCh(c)) lastBreak = items.length - 1;
      }
      lines.push(items);
      if (wrapped) { i = j; continue; }
      if (endNl) { i = j + 1; if (i >= cl.length && cl[cl.length - 1] && cl[cl.length - 1].nl) { lines.push([]); break; } continue; }
      break;
    }
    return lines;
  }

  /* ---- 描画 ---- */
  function colorsFor(s) { return { bg: s.bg, fg: s.fg }; }
  function draw() { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; paint(); }); }
  function paint() {
    if (!V.built || A.view() !== 'preview') return;
    var p = P(), s = S(), m = p.metrics, dpr = window.devicePixelRatio || 1;
    var W = Math.max(200, wrap.clientWidth - 2), pad = 20;
    var sizes = s.multi ? s.sizes.slice() : [s.size], cl = shape(s.text, s); V.cl = cl;
    var rows = [], totalH = pad, em = (m.ascender - m.descender), lineMetric = em + m.lineGap;
    sizes.forEach(function (px) {
      var sc = px / m.upm, maxW = (W - pad * 2) / sc, lines = layout(cl, maxW, s);
      var lineH = Math.max(4, lineMetric * sc * (s.lh / 100)), labelH = s.multi ? 18 : 0;
      var h = labelH + lines.length * lineH + 12;
      rows.push({ px: px, sc: sc, lines: lines, lineH: lineH, labelH: labelH, y0: totalH, h: h });
      totalH += h;
    });
    totalH += pad;
    if (totalH * dpr > 30000) dpr = 1;
    cv.style.width = W + 'px'; cv.style.height = Math.min(totalH, 30000) + 'px';
    cv.width = Math.round(W * dpr); cv.height = Math.round(Math.min(totalH, 30000) * dpr);
    var ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var col = colorsFor(s), css = getComputedStyle(document.documentElement), accent = css.getPropertyValue('--accent').trim(), guide = css.getPropertyValue('--guide').trim();
    ctx.fillStyle = col.bg; ctx.fillRect(0, 0, W, totalH);
    V.hits = []; var miss = new Map();
    rows.forEach(function (row) {
      var hitRow = { y0: row.y0, y1: row.y0 + row.h, sc: row.sc, lines: [] };
      if (s.multi) { ctx.fillStyle = col.fg; ctx.globalAlpha = .45; ctx.font = '11px sans-serif'; ctx.fillText(row.px + 'px', pad, row.y0 + 12); ctx.globalAlpha = 1; }
      row.lines.forEach(function (items, li) {
        var top = row.y0 + row.labelH + li * row.lineH, base = top + (row.lineH - em * row.sc) / 2 + m.ascender * row.sc;
        if (s.guides) {
          ctx.lineWidth = 1; ctx.strokeStyle = guide; ctx.globalAlpha = .6; ctx.beginPath(); ctx.moveTo(pad, Math.round(base) + .5); ctx.lineTo(W - pad, Math.round(base) + .5); ctx.stroke();
          ctx.strokeStyle = col.fg; ctx.globalAlpha = .18; ctx.beginPath();
          [m.ascender, m.descender, m.xHeight, m.capHeight].forEach(function (v) { var yy = Math.round(base - v * row.sc) + .5; ctx.moveTo(pad, yy); ctx.lineTo(W - pad, yy); });
          ctx.stroke(); ctx.globalAlpha = 1;
        }
        var hl = { base: base, items: [] };
        items.forEach(function (it) {
          var cp = it.c.g, g = p.glyphs[cp], st = glyphState(cp), X = pad + it.x * row.sc;
          hl.items.push({ x: X, adv: it.adv * row.sc, cp: cp, key: it.c.s + it.c.n - 1 });
          if (st === 'ok' && g && g.outline && g.outline.length) {
            var cls = !s.mono && FS.colorLayers && FS.colorLayers(g);
            ctx.save(); ctx.translate(X, base); ctx.scale(row.sc, -row.sc);
            if (cls) cls.forEach(function (Lc) { ctx.globalAlpha = Lc.alpha; ctx.fillStyle = Lc.color || col.fg; ctx.fill(pathOf(Lc.outline), 'nonzero'); });
            else { ctx.fillStyle = col.fg; ctx.fill(pathOf(g.outline), 'nonzero'); }
            ctx.restore();
          }
          if (st !== 'ok') {
            if (!miss.has(cp)) miss.set(cp, st);
            if (s.missing) {
              var bx = X, by = base - m.ascender * row.sc, bw = it.adv * row.sc, bh = em * row.sc;
              ctx.save(); ctx.strokeStyle = '#d94a4a'; ctx.setLineDash([4, 3]); ctx.lineWidth = 1; ctx.strokeRect(bx + .5, by + .5, Math.max(2, bw - 1), bh);
              ctx.setLineDash([]); ctx.fillStyle = '#d94a4a'; ctx.globalAlpha = .28; ctx.font = Math.round(row.px * .8) + 'px ' + css.getPropertyValue('--font');
              ctx.textAlign = 'center'; ctx.fillText(chr(cp), bx + bw / 2, base); ctx.restore();
            }
          }
          if (it.c.lig || it.c.sub) { ctx.save(); ctx.fillStyle = accent; ctx.globalAlpha = .9; ctx.fillRect(X, base + Math.max(2, m.descender * row.sc) + 2 - 0, Math.max(2, it.adv * row.sc), 2); ctx.restore(); }
        });
        hitRow.lines.push(hl);
        // 字間編集（プレビュー専用）のハンドルと選択中の字間
        if (V.mode === 'gap') items.forEach(function (it, ix) {
          var nx = items[ix + 1]; if (!nx) return;
          var key = it.c.s + it.c.n - 1, gv = s.gaps[key] || 0, on = V.gsel && V.gsel.key === key;
          var xa = pad + (it.x + it.adv) * row.sc, xb = pad + nx.x * row.sc, y0 = base - m.ascender * row.sc, hh = em * row.sc, yb = base - m.descender * row.sc + 5;
          ctx.save();
          if (on) {
            ctx.fillStyle = GAPCOL; ctx.globalAlpha = .18; ctx.fillRect(Math.min(xa, xb) - 1, y0, Math.max(2, Math.abs(xb - xa)) + 2, hh);
            ctx.globalAlpha = 1; ctx.strokeStyle = GAPCOL; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(xb + .5, y0 - 4); ctx.lineTo(xb + .5, y0 + hh + 4); ctx.stroke();
            ctx.fillStyle = GAPCOL; ctx.font = '11px sans-serif'; ctx.fillText('字間 ' + (V.gsel.v >= 0 ? '+' : '') + V.gsel.v, xb + 4, y0 - 6);
          }
          ctx.fillStyle = gv || on ? GAPCOL : accent; ctx.globalAlpha = gv || on ? 1 : .45;
          ctx.beginPath(); ctx.moveTo(xb, yb - 5); ctx.lineTo(xb - 4, yb + 3); ctx.lineTo(xb + 4, yb + 3); ctx.closePath(); ctx.fill();
          ctx.restore();
        });
        // 選択中のペア
        if (V.sel && V.mode === 'kern') items.forEach(function (it, ix) {
          var nx = items[ix + 1]; if (!nx) return;
          if (it.c.g === V.sel.l && nx.c.g === V.sel.r) {
            var xa = pad + (it.x + it.adv) * row.sc, xb = pad + nx.x * row.sc, y0 = base - m.ascender * row.sc, hh = em * row.sc;
            ctx.save(); ctx.fillStyle = accent; ctx.globalAlpha = .16; ctx.fillRect(Math.min(xa, xb) - 1, y0, Math.max(2, Math.abs(xb - xa)) + 2, hh);
            ctx.globalAlpha = 1; ctx.strokeStyle = accent; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(xb + .5, y0 - 4); ctx.lineTo(xb + .5, y0 + hh + 4); ctx.stroke();
            ctx.fillStyle = accent; ctx.font = '11px sans-serif'; ctx.fillText((V.sel.v >= 0 ? '+' : '') + V.sel.v, xb + 4, y0 - 6); ctx.restore();
          }
        });
      });
      V.hits.push(hitRow);
    });
    // 未作成グリフの一覧を更新
    var list = Array.from(miss.entries());
    var sig = list.map(function (e) { return e[0] + e[1]; }).join(',');
    if (sig !== V.missSig) { V.missSig = sig; V.missing = list; renderMissing(); }
  }

  /* ---- ポインター（カーニングの選択・ドラッグ調整） ---- */
  function pairAt(e) {
    var r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, best = null;
    V.hits.forEach(function (row) {
      if (y < row.y0 || y > row.y1) return;
      row.lines.forEach(function (ln) {
        var m = P().metrics, top = ln.base - m.ascender * row.sc - 6, bot = ln.base - m.descender * row.sc + 12;
        if (y < top || y > bot) return;
        for (var i = 0; i < ln.items.length - 1; i++) {
          var a = ln.items[i], b = ln.items[i + 1], bx = (a.x + a.adv + b.x) / 2, d = Math.abs(x - bx);
          if (!best || d < best.d) best = { d: d, l: a.cp, r: b.cp, sc: row.sc, key: a.key };
        }
      });
    });
    return best && best.d < 40 ? best : null;
  }
  function onDown(e) {
    var b = pairAt(e);
    if (V.mode === 'gap') {
      if (!b) { V.gsel = null; renderGap(); draw(); return; }
      V.gsel = { key: b.key, l: b.l, r: b.r, v: gapOf(b.key) };
      V.drag = { x: e.clientX, v0: V.gsel.v, sc: b.sc, moved: false };
      cv.setPointerCapture(e.pointerId); renderGap(); draw(); cv.focus(); return;
    }
    if (!b) { V.sel = null; renderPair(); draw(); return; }
    V.sel = { l: b.l, r: b.r, v: kernOf(b.l, b.r) };
    V.drag = { x: e.clientX, v0: V.sel.v, sc: b.sc, moved: false };
    cv.setPointerCapture(e.pointerId); renderPair(); draw(); cv.focus();
  }
  function onMove(e) {
    if (!V.drag) return;
    var gm = V.mode === 'gap', cur = gm ? V.gsel : V.sel; if (!cur) return;
    var dx = (e.clientX - V.drag.x) / V.drag.sc;
    if (!V.drag.moved && Math.abs(dx) * V.drag.sc < 3) return;
    V.drag.moved = true; cur.v = Math.round(V.drag.v0 + dx);
    if (gm) setGap(cur.key, cur.v, cur.l, cur.r); else setKern(cur.l, cur.r, cur.v);
    draw();
  }
  function onUp(e) {
    if (!V.drag) return; var moved = V.drag.moved; V.drag = null;
    try { cv.releasePointerCapture(e.pointerId); } catch (x) { /* 無視 */ }
    if (moved) { if (V.mode === 'gap') renderGap(); else { renderPair(); renderKernList(); } }
  }
  function nudgePair(d) {
    if (!V.sel) return; V.sel.v += d; setKern(V.sel.l, V.sel.r, V.sel.v); renderPair(); renderKernList(); draw();
  }
  function nudgeGap(d) {
    if (!V.gsel) return; V.gsel.v += d; setGap(V.gsel.key, V.gsel.v, V.gsel.l, V.gsel.r); renderGap(); draw();
  }

  /* ---- 字間（プレビュー専用）: この文章の見え方だけを変える。フォントのカーニング・書き出しには影響しない ----
     字間の位置は「文章の何文字目の右」で覚える（合字は最後の文字の位置）。 */
  function gapOf(key) { return S().gaps[key] || 0; }
  function setGap(key, v, l, r) {
    var G = S().gaps; v = Math.round(v);
    var keys = [key];
    if (S().gapAll && l !== undefined) keys = pairKeys(l, r, key);
    keys.forEach(function (k) { if (!v) delete G[k]; else G[k] = v; });
    dirty();
  }
  /* いまの文章の中で「左 l・右 r」が並んでいる字間の位置をすべて返す（selfは必ず含める） */
  function pairKeys(l, r, self) {
    var out = [self], cl = V.cl;
    for (var i = 0; i < cl.length - 1; i++) {
      var a = cl[i], b = cl[i + 1];
      if (a.nl || b.nl || a.g !== l || b.g !== r) continue;
      var k = a.s + a.n - 1; if (k !== self) out.push(k);
    }
    return out;
  }
  /* 文章を編集したとき、変わっていない部分の字間調整を新しい位置へ移す */
  function remapGaps(oldT, newT) {
    var G = S().gaps, keys = Object.keys(G); if (!keys.length) return;
    var a = Array.from(oldT.replace(/\r/g, '')), b = Array.from(newT.replace(/\r/g, ''));
    var lim = Math.min(a.length, b.length), p = 0, q = 0;
    while (p < lim && a[p] === b[p]) p++;
    while (q < lim - p && a[a.length - 1 - q] === b[b.length - 1 - q]) q++;
    var delta = b.length - a.length, out = {};
    keys.forEach(function (ks) {
      var k = +ks;
      if (k + 1 < p) out[k] = G[ks];
      else if (k >= a.length - q) out[k + delta] = G[ks];
    });
    S().gaps = out; V.gsel = null;
  }
  function setMode(m) {
    V.mode = m; V.sel = null; V.gsel = null;
    root.querySelectorAll('[data-mode]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.mode === m)); });
    var d = $('#pvGapD'), kd = $('#pvKernD'); if (d) d.open = m === 'gap'; if (kd) kd.open = m === 'kern';
    cv.style.cursor = m === 'gap' ? 'ew-resize' : '';
    renderPair(); renderGap(); draw();
  }
  /* 字間調整をカーニング（フォントのデータ）へ反映する。同じ組み合わせの全箇所に効く */
  function commitGapPair(l, r, key) {
    var v = gapOf(key); if (!v) return;
    setKern(l, r, kernOf(l, r) + v);
    var G = S().gaps;
    pairKeys(l, r, key).forEach(function (k) { if (G[k] === v) delete G[k]; });
    V.gsel = null; dirty(); renderGap(); renderKernList(); draw();
    A.toast('字間 ' + (v > 0 ? '+' : '') + v + ' をカーニングに反映しました（' + chr(l) + chr(r) + '）');
  }
  function commitGapAll() {
    var G = S().gaps, cl = V.cl, pairs = new Map(), skip = 0, done = 0;
    for (var i = 0; i < cl.length - 1; i++) {
      var a = cl[i], b = cl[i + 1]; if (a.nl || b.nl) continue;
      var k = a.s + a.n - 1; if (!G[k]) continue;
      var pk = a.g * 0x200000 + b.g, e = pairs.get(pk);
      if (!e) { e = { l: a.g, r: b.g, vals: [], keys: [] }; pairs.set(pk, e); }
      e.vals.push(G[k]); e.keys.push(k);
    }
    if (!pairs.size) { A.toast('反映できる字間調整がありません', true); return; }
    pairs.forEach(function (e) {
      if (e.vals.some(function (v) { return v !== e.vals[0]; })) { skip++; return; }
      setKern(e.l, e.r, kernOf(e.l, e.r) + e.vals[0]); e.keys.forEach(function (k) { delete G[k]; }); done++;
    });
    V.gsel = null; dirty(); renderGap(); renderKernList(); draw();
    A.toast(done + '組をカーニングに反映しました' + (skip ? '（箇所ごとに値が違う ' + skip + '組は、そのまま残しています）' : ''), !done);
  }

  /* ---- パネル ---- */
  function renderPair() {
    var el = $('#pvPair'); if (!el) return;
    if (!V.sel) { el.innerHTML = '<p class="help">文章の文字と文字のあいだをクリックすると、そのペアのカーニングを調整できます（左右にドラッグ、または矢印キーでも調整）。</p>'; return; }
    el.innerHTML = '<div class="pairhead"><span class="pch">' + esc(chr(V.sel.l)) + '</span><span class="pcs">／</span><span class="pch">' + esc(chr(V.sel.r)) + '</span><span class="pcd">U+' + hex(V.sel.l) + ' / U+' + hex(V.sel.r) + '</span></div>' +
      '<div class="row"><button data-k="-10">−10</button><button data-k="-1">−1</button><input type="number" id="pvKv" value="' + V.sel.v + '" style="width:72px"><button data-k="1">＋1</button><button data-k="10">＋10</button></div>' +
      '<div class="row"><button data-kact="zero">この組を削除（0）</button></div>';
  }
  function renderGap() {
    var el = $('#pvGap'); if (!el) return;
    var n = Object.keys(S().gaps).length; $('#pvGCount').textContent = n ? n + '箇所' : '';
    $('[data-pa=gapclear]').disabled = $('[data-pa=gapcommitall]').disabled = !n;
    if (V.mode !== 'gap') { el.innerHTML = '<p class="help">上の「字間編集（プレビュー専用）」に切り替えると、文章の文字と文字のあいだを1か所ずつ調整できます。</p>'; return; }
    if (!V.gsel) { el.innerHTML = '<p class="help">文字と文字のあいだ（下の▲）をクリックして、左右にドラッグ（または矢印キー）で字間を調整します。</p>'; return; }
    var g = V.gsel;
    el.innerHTML = '<div class="pairhead"><span class="pch">' + esc(chr(g.l)) + '</span><span class="pcs">／</span><span class="pch">' + esc(chr(g.r)) + '</span><span class="pcd">文章の ' + (g.key + 1) + ' 文字目の右</span></div>' +
      '<div class="row"><button data-g="-10">−10</button><button data-g="-1">−1</button><input type="number" id="pvGv" value="' + g.v + '" style="width:72px"><button data-g="1">＋1</button><button data-g="10">＋10</button></div>' +
      '<div class="row"><button data-pa="gapzero">この字間を戻す（0）</button><button data-pa="gapcommit"' + (g.v ? '' : ' disabled') + '>この組をカーニングに反映</button></div>';
  }
  function renderKernList() {
    var el = $('#pvKList'); if (!el) return;
    var K = P().kerning.slice().sort(function (a, b) { return (a.left - b.left) || (a.right - b.right); }), f = V.kfilter;
    if (f) K = K.filter(function (k) { return chr(k.left).indexOf(f) >= 0 || chr(k.right).indexOf(f) >= 0; });
    $('#pvKCount').textContent = P().kerning.length + '組' + (f ? '（絞り込み ' + K.length + '組）' : '');
    var h = K.slice(0, 200).map(function (k) {
      return '<div class="krow" data-l="' + k.left + '" data-r="' + k.right + '"><span class="kp">' + esc(chr(k.left)) + esc(chr(k.right)) + '</span><input type="number" value="' + k.value + '"><button class="tx" data-kdel="1" title="削除">×</button></div>';
    }).join('');
    if (K.length > 200) h += '<p class="help">先頭200組のみ表示しています。絞り込みを使ってください。</p>';
    el.innerHTML = h || '<p class="help">まだカーニングのペアがありません。</p>';
  }
  function renderLig() {
    var el = $('#pvLList'); if (!el) return;
    el.innerHTML = (P().ligatures || []).map(function (l, i) {
      return '<div class="krow" data-i="' + i + '"><span class="kp">' + esc(l.seq.map(chr).join('')) + ' → ' + esc(chr(l.glyph)) + '</span><span class="pcd">U+' + hex(l.glyph) + '</span><button class="tx" data-ldel="1">×</button></div>';
    }).join('') || '<p class="help">合字はまだありません。</p>';
  }
  function renderSub() {
    var el = $('#pvSList'); if (!el) return;
    var subs = P().substitutions || [], used = {};
    el.innerHTML = subs.map(function (r, i) {
      used[r.feature] = true;
      return '<div class="krow" data-i="' + i + '"><span class="kp">' + esc(chr(r.from)) + ' → ' + esc(chr(r.to)) + '</span><span class="pcd">' + esc(r.feature) + '</span><button class="tx" data-sdel="1">×</button></div>';
    }).join('') || '<p class="help">グリフ置換はまだありません。</p>';
    var s = S();
    $('#pvFeats').innerHTML = FEATURES.filter(function (f) { return used[f[0]]; }).map(function (f) {
      var on = s.feats[f[0]] === undefined ? f[0] === 'calt' : s.feats[f[0]];
      return '<label class="chk"><input type="checkbox" data-feat="' + f[0] + '"' + (on ? ' checked' : '') + '> ' + f[1] + ' を適用</label>';
    }).join('');
  }
  function renderMissing() {
    var el = $('#pvMiss'); if (!el) return;
    if (!V.missing.length) { el.innerHTML = '<p class="help">文章の文字は、すべてグリフがあります。</p>'; $('#pvMissAct').hidden = true; return; }
    el.innerHTML = V.missing.map(function (e) {
      return '<button class="chip' + (V.msel === e[0] ? ' on' : '') + '" data-cp="' + e[0] + '" title="U+' + hex(e[0]) + (e[1] === 'none' ? '（未登録）' : '（登録済みだが空）') + '">' + esc(e[0] === 32 ? '␣' : chr(e[0])) + (e[1] === 'none' ? '' : '<i>空</i>') + '</button>';
    }).join('');
    $('#pvMissAct').hidden = false;
    var n = V.missing.filter(function (e) { return e[1] === 'none'; }).length;
    $('[data-pa=regmiss]').textContent = '未登録の ' + n + '字をグリフ一覧に登録'; $('[data-pa=regmiss]').disabled = !n;
    $('[data-pa=editp]').disabled = $('[data-pa=editv]').disabled = V.msel === null;
  }

  var SW = ['#111111', '#ffffff', '#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#8e24aa'];
  function build() {
    root = document.getElementById('v-preview');
    root.innerHTML =
      '<div class="pvwrap"><div class="pvmain">' +
      '<div class="gbar"><div class="row" role="group" aria-label="文字間の編集方法"><button data-mode="kern" aria-pressed="true" title="文字の組み合わせごとに調整し、フォントに保存します">カーニング編集（フォントに保存）</button><button data-mode="gap" aria-pressed="false" title="この文章の見え方だけを調整します。フォントには影響しません">字間編集（プレビュー専用）</button></div><textarea id="pvText" rows="2" placeholder="ここに文章を入力（制作中のフォントで表示されます）" aria-label="プレビューする文章"></textarea>' +
      '<div class="row"><button data-s="ja">いろは</button><button data-s="ja2">文章</button><button data-s="kana">かな一覧</button><button data-s="en">英数</button><button data-s="all" title="登録済みの全グリフ">全グリフ</button></div></div>' +
      '<div class="pvscroll" id="pvScroll"><canvas id="pvCv" tabindex="0" aria-label="プレビュー"></canvas></div></div>' +
      '<aside class="gpanel">' +
      '<h3>表示</h3>' +
      '<div class="fld"><label><span>文字サイズ（px）</span><input type="number" data-p="size" min="6" max="400"></label>' +
      '<label><span>行間（%）</span><input type="number" data-p="lh" min="50" max="400"></label>' +
      '<label><span>文字間隔（units）</span><input type="number" data-p="ls" min="-500" max="1000"></label>' +
      '<label><span>背景色</span><input type="color" data-p="bg"></label><label><span>文字色</span><input type="color" data-p="fg"></label></div>' +
      '<div class="pvsw"><span>文字色</span>' + SW.map(function (c) { return '<button data-pcolor="fg:' + c + '" style="background:' + c + '" title="文字色 ' + c + '" aria-label="文字色 ' + c + '"></button>'; }).join('') + '</div>' +
      '<div class="pvsw"><span>背景色</span>' + SW.map(function (c) { return '<button data-pcolor="bg:' + c + '" style="background:' + c + '" title="背景色 ' + c + '" aria-label="背景色 ' + c + '"></button>'; }).join('') + '</div>' +
      '<div class="row"><button data-pa="swap">背景と文字色を入れ替え</button></div>' +
      '<label class="chk"><input type="checkbox" data-p="mono"> カラーグリフも文字色の単色で表示</label>' +
      '<label class="chk"><input type="checkbox" data-p="wrap"> 折り返す</label>' +
      '<label class="chk"><input type="checkbox" data-p="guides"> ガイド線を表示</label>' +
      '<label class="chk"><input type="checkbox" data-p="missing"> 未作成グリフを赤い枠で表示</label>' +
      '<label class="chk"><input type="checkbox" data-p="kern"> カーニングを適用</label>' +
      '<label class="chk"><input type="checkbox" data-p="liga"> 合字を適用</label>' +
      '<label class="chk"><input type="checkbox" data-p="multi"> 複数サイズで比較（12・16・24・32・48・72px）</label>' +
      '<details open id="pvKernD"><summary>カーニング <span id="pvKCount" class="cnt"></span></summary>' +
      '<div id="pvPair"></div>' +
      '<div class="fld"><label><span>左の文字</span><input type="text" id="pvKL" maxlength="8"></label><label><span>右の文字</span><input type="text" id="pvKR" maxlength="8"></label><label><span>値（units）</span><input type="number" id="pvKV" value="-40"></label></div><div class="row"><button data-pa="addk">ペアを追加／更新</button></div>' +
      '<label><span class="help">一覧の絞り込み（文字）</span><input type="text" id="pvKF" maxlength="4"></label><div id="pvKList" class="klist"></div>' +
      '<div class="row"><button data-pa="clrk">カーニングをすべて削除</button></div></details>' +
      '<details id="pvGapD"><summary>字間（プレビュー専用） <span id="pvGCount" class="cnt"></span></summary>' +
      '<p class="help">この文章の見え方だけを変えます。フォントのカーニング・書き出しには影響しません。必要なものだけ、あとからカーニングに反映できます。</p>' +
      '<label class="chk"><input type="checkbox" data-p="gapOn"> 字間の調整を表示に反映する</label>' +
      '<label class="chk"><input type="checkbox" data-p="gapAll"> 同じ文字の組み合わせすべてに同じ値を適用</label>' +
      '<div id="pvGap"></div>' +
      '<div class="row"><button data-pa="gapclear">字間調整をすべて戻す</button><button data-pa="gapcommitall">すべてカーニングに反映</button></div></details>' +
      '<details><summary>合字</summary><div class="fld"><label><span>文字の並び（例: fi）</span><input type="text" id="pvLS" maxlength="8"></label><label><span>置き換えるグリフ（文字・U+E000）</span><input type="text" id="pvLG" maxlength="8"></label></div><div class="row"><button data-pa="addl">合字を追加</button></div><div id="pvLList" class="klist"></div></details>' +
      '<details><summary>グリフ置換</summary><div class="fld"><label><span>元の文字</span><input type="text" id="pvSF" maxlength="8"></label><label><span>置換後の文字</span><input type="text" id="pvST" maxlength="8"></label>' +
      '<label><span>機能</span><select id="pvSX">' + FEATURES.map(function (f) { return '<option value="' + f[0] + '">' + f[1] + '</option>'; }).join('') + '</select></label></div><div class="row"><button data-pa="adds">置換を追加</button></div><div id="pvFeats"></div><div id="pvSList" class="klist"></div></details>' +
      '<details open><summary>未作成グリフの確認</summary><div id="pvMiss" class="chips"></div><div id="pvMissAct" class="stack" hidden><button data-pa="regmiss">登録</button><button data-pa="editp">選んだ文字をピクセルで編集</button><button data-pa="editv">選んだ文字をベクターで編集</button></div></details>' +
      '<p class="help">合字・グリフ置換は、書き出し（Phase 6）でOpenTypeの機能（liga・calt など）として出力します。</p>' +
      '</aside></div>';
    cv = $('#pvCv'); wrap = $('#pvScroll');
    cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointermove', onMove); cv.addEventListener('pointerup', onUp); cv.addEventListener('pointercancel', onUp);
    cv.addEventListener('keydown', function (e) {
      if (!(V.mode === 'gap' ? V.gsel : V.sel)) return;
      var d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (!d) return;
      e.preventDefault(); (V.mode === 'gap' ? nudgeGap : nudgePair)(d * (e.shiftKey ? 10 : 1));
    });
    var pn = root.querySelector('.gpanel');
    pn.addEventListener('input', function (e) { var t = e.target; if (t.dataset.p && t.type === 'color') { S()[t.dataset.p] = t.value; dirty(); draw(); } else if (t.dataset.p && t.type !== 'checkbox') onPref(t); });
    pn.addEventListener('change', onPanelChange);
    pn.addEventListener('click', onPanelClick);
    $('#pvText').addEventListener('input', function (e) { var old = S().text; S().text = e.target.value; remapGaps(old, S().text); renderGap(); dirty(); draw(); });
    $('.gbar').addEventListener('click', function (e) {
      var b = e.target.closest('[data-s]'); if (!b) return;
      var t;
      if (b.dataset.s === 'all') t = Object.keys(P().glyphs).map(Number).sort(function (a, c) { return a - c; }).filter(function (cp) { return cp > 32; }).slice(0, 3000).map(chr).join('');
      else t = SAMPLES[b.dataset.s];
      S().text = t; S().gaps = {}; V.gsel = null; $('#pvText').value = t; renderGap(); dirty(); draw();
    });
    $('.gbar').addEventListener('click', function (e) { var mb = e.target.closest('[data-mode]'); if (mb) setMode(mb.dataset.mode); });
    if (window.ResizeObserver) new ResizeObserver(function () { draw(); }).observe(wrap);
    new MutationObserver(function () { draw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    V.built = true;
  }
  function onPref(t) {
    var s = S(), k = t.dataset.p, n = Number(t.value);
    if (!isFinite(n)) return;
    var lim = { size: [6, 400], lh: [50, 400], ls: [-500, 1000] }[k]; if (!lim) return;
    s[k] = Math.max(lim[0], Math.min(lim[1], n)); dirty(); draw();
  }
  function onPanelChange(e) {
    var t = e.target, s = S();
    if (t.dataset.p) {
      var k = t.dataset.p;
      if (t.type === 'checkbox') s[k] = t.checked; else if (t.type === 'color') s[k] = t.value; else return;
      dirty(); draw(); return;
    }
    if (t.dataset.feat) { s.feats[t.dataset.feat] = t.checked; dirty(); draw(); return; }
    if (t.id === 'pvKv' && V.sel) { V.sel.v = Math.round(Number(t.value) || 0); setKern(V.sel.l, V.sel.r, V.sel.v); renderKernList(); draw(); return; }
    if (t.id === 'pvGv' && V.gsel) { V.gsel.v = Math.round(Number(t.value) || 0); setGap(V.gsel.key, V.gsel.v, V.gsel.l, V.gsel.r); renderGap(); draw(); return; }
    if (t.id === 'pvKF') { V.kfilter = t.value.trim(); renderKernList(); return; }
    var row = t.closest('.krow');
    if (row && row.dataset.l !== undefined && t.type === 'number') {
      setKern(+row.dataset.l, +row.dataset.r, Number(t.value) || 0);
      if (V.sel && V.sel.l === +row.dataset.l && V.sel.r === +row.dataset.r) { V.sel.v = kernOf(V.sel.l, V.sel.r); renderPair(); }
      renderKernList(); draw();
    }
  }
  function onPanelClick(e) {
    var pcb = e.target.closest('[data-pcolor]');
    if (pcb) { var kv = pcb.dataset.pcolor.split(':'); S()[kv[0]] = kv[1]; dirty(); syncInputs(); draw(); return; }
    var s = S(), p = P();
    var gb = e.target.closest('[data-g]');
    if (gb) { nudgeGap(Number(gb.dataset.g)); return; }
    var kb = e.target.closest('[data-k]');
    if (kb) { nudgePair(Number(kb.dataset.k)); return; }
    var chip = e.target.closest('.chip');
    if (chip) { V.msel = +chip.dataset.cp; renderMissing(); return; }
    var row = e.target.closest('.krow');
    if (e.target.dataset.kdel && row) { setKern(+row.dataset.l, +row.dataset.r, 0); if (V.sel && V.sel.l === +row.dataset.l && V.sel.r === +row.dataset.r) { V.sel.v = 0; renderPair(); } renderKernList(); draw(); return; }
    if (e.target.dataset.ldel && row) { p.ligatures.splice(+row.dataset.i, 1); dirty(); renderLig(); draw(); return; }
    if (e.target.dataset.sdel && row) { p.substitutions.splice(+row.dataset.i, 1); dirty(); renderSub(); draw(); return; }
    if (row && row.dataset.l !== undefined && e.target.tagName !== 'INPUT') { V.sel = { l: +row.dataset.l, r: +row.dataset.r, v: kernOf(+row.dataset.l, +row.dataset.r) }; renderPair(); draw(); return; }
    var b = e.target.closest('[data-pa]'); if (!b || b.disabled) return;
    var a = b.dataset.pa;
    if (a === 'gapzero') { if (V.gsel) { V.gsel.v = 0; setGap(V.gsel.key, 0, V.gsel.l, V.gsel.r); renderGap(); draw(); } }
    else if (a === 'gapcommit') { if (V.gsel) commitGapPair(V.gsel.l, V.gsel.r, V.gsel.key); }
    else if (a === 'gapclear') {
      var gn = Object.keys(s.gaps).length; if (!gn) return;
      A.ask('字間調整をすべて戻す', gn + '箇所の字間調整（プレビュー専用）をすべて0に戻します。', '戻す', true).then(function (ok) { if (!ok) return; s.gaps = {}; V.gsel = null; dirty(); renderGap(); draw(); });
    }
    else if (a === 'gapcommitall') {
      if (!Object.keys(s.gaps).length) return;
      A.ask('すべてカーニングに反映', '字間調整を、文字の組み合わせごとのカーニング（フォントのデータ）に加えます。同じ組み合わせの他の場所の見え方も変わります。', '反映する').then(function (ok) { if (ok) commitGapAll(); });
    }
    else if (a === 'swap') { var t = s.bg; s.bg = s.fg; s.fg = t; dirty(); syncInputs(); draw(); }
    else if (a === 'addk') {
      var l = parseCp($('#pvKL').value), r = parseCp($('#pvKR').value), v = Math.round(Number($('#pvKV').value));
      if (l === null || r === null) { A.toast('左右の文字を1文字ずつ（または U+3042 の形式で）入力してください', true); return; }
      if (!isFinite(v) || v === 0) { A.toast('値は0以外の整数で入力してください', true); return; }
      setKern(l, r, v); V.sel = { l: l, r: r, v: v }; renderPair(); renderKernList(); draw(); A.toast('カーニングを設定しました');
    }
    else if (a === 'clrk') {
      if (!p.kerning.length) return;
      A.ask('カーニングをすべて削除', p.kerning.length + '組のカーニングをすべて削除します。', '削除', true).then(function (ok) { if (!ok) return; p.kerning.length = 0; V.kver++; V.sel = null; dirty(); renderPair(); renderKernList(); draw(); });
    }
    else if (a === 'addl') {
      var seq = Array.from($('#pvLS').value.trim()).map(function (c) { return c.codePointAt(0); }), g = parseCp($('#pvLG').value);
      if (seq.length < 2) { A.toast('合字にする文字は2文字以上入力してください', true); return; }
      if (g === null) { A.toast('置き換えるグリフを1文字（または U+E000 の形式で）入力してください', true); return; }
      if (p.ligatures.some(function (l) { return l.seq.join(',') === seq.join(','); })) { A.toast('同じ並びの合字がすでにあります', true); return; }
      if (!p.glyphs[g]) { A.register(g); A.toast('置き換え先のグリフ（U+' + hex(g) + '）を登録しました。描画してください'); }
      p.ligatures.push({ seq: seq, glyph: g }); dirty(); renderLig(); draw();
    }
    else if (a === 'adds') {
      var f = parseCp($('#pvSF').value), to = parseCp($('#pvST').value), feat = $('#pvSX').value;
      if (f === null || to === null) { A.toast('元の文字と置換後の文字を1文字ずつ入力してください', true); return; }
      if (f === to) { A.toast('同じ文字には置換できません', true); return; }
      if (p.substitutions.some(function (r) { return r.from === f && r.feature === feat; })) { A.toast('同じ機能で、その文字の置換がすでにあります', true); return; }
      if (!p.glyphs[to]) { A.register(to); A.toast('置換後のグリフ（U+' + hex(to) + '）を登録しました。描画してください'); }
      p.substitutions.push({ from: f, to: to, feature: feat }); dirty(); renderSub(); draw();
    }
    else if (a === 'regmiss') {
      var cps = V.missing.filter(function (e2) { return e2[1] === 'none'; }).map(function (e2) { return e2[0]; });
      cps.forEach(function (cp) { A.register(cp); });
      A.reload(); A.toast(cps.length + '字を登録しました（空のグリフ）。一覧や編集画面で描けます'); draw();
    }
    else if (a === 'editp') { if (V.msel !== null) FS.PixelEditor.open(V.msel); }
    else if (a === 'editv') { if (V.msel !== null) FS.VectorEditor.open(V.msel); }
  }
  function syncInputs() {
    var s = S();
    root.querySelectorAll('[data-p]').forEach(function (el) {
      var k = el.dataset.p; if (el.type === 'checkbox') el.checked = !!s[k]; else el.value = s[k];
    });
    $('#pvText').value = s.text;
  }

  function show() {
    if (!V.built) build();
    var p = P(); V.sel = null; V.gsel = null; V.msel = null; V.missSig = null; V.kver++;
    syncInputs(); setMode(V.mode); renderKernList(); renderLig(); renderSub();
    requestAnimationFrame(draw);
  }
  FS.Preview = { init: function (app) { A = app; }, show: show, hide: function () { }, reset: function () { V.sel = null; V.gsel = null; V.kproj = null; V.missSig = null; }, _shape: shape, _layout: layout };
})();

/* ============================================================
 * ===== ファイル: image-export.js (元 fontstudio-image-export.js) =====
 * ============================================================ */
;/* Font Studio — image-export.js : グリフを画像（PNG・SVG）で書き出し（EditorSコスチュームZIP／Scratch sprite3／PNGのZIP） */
(function () {
  'use strict';
  var FS = window.FS = window.FS || {};
  var esc = FS.esc, hex = FS.hex;
  var A = null;

  /* ================= MD5・CRC32・ZIP書き出し（外部ライブラリなし） ================= */
  function md5(u8) {
    var K = [], S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21], i;
    for (i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0;
    var n = u8.length, blocks = ((n + 8) >>> 6) + 1, buf = new Uint8Array(blocks * 64);
    buf.set(u8); buf[n] = 0x80;
    var dv = new DataView(buf.buffer); dv.setUint32(blocks * 64 - 8, (n << 3) >>> 0, true); dv.setUint32(blocks * 64 - 4, n >>> 29, true);
    var a0 = 0x67452301 | 0, b0 = 0xefcdab89 | 0, c0 = 0x98badcfe | 0, d0 = 0x10325476 | 0;
    for (var o = 0; o < blocks * 64; o += 64) {
      var M = []; for (i = 0; i < 16; i++) M[i] = dv.getUint32(o + i * 4, true);
      var a = a0, b = b0, c = c0, d = d0;
      for (i = 0; i < 64; i++) {
        var F, g;
        if (i < 16) { F = (b & c) | (~b & d); g = i; }
        else if (i < 32) { F = (d & b) | (~d & c); g = (5 * i + 1) % 16; }
        else if (i < 48) { F = b ^ c ^ d; g = (3 * i + 5) % 16; }
        else { F = c ^ (b | ~d); g = (7 * i) % 16; }
        F = (F + a + K[i] + M[g]) | 0; a = d; d = c; c = b;
        var s = S[(i >> 4) * 4 + (i & 3)]; b = (b + ((F << s) | (F >>> (32 - s)))) | 0;
      }
      a0 = (a0 + a) | 0; b0 = (b0 + b) | 0; c0 = (c0 + c) | 0; d0 = (d0 + d) | 0;
    }
    var out = '';
    [a0, b0, c0, d0].forEach(function (v) { for (var k = 0; k < 4; k++) out += ('0' + ((v >>> (k * 8)) & 255).toString(16)).slice(-2); });
    return out;
  }
  var CRC = null;
  function crc32(u8) {
    if (!CRC) { CRC = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; } }
    var crc = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) crc = CRC[(crc ^ u8[i]) & 255] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  /* 無圧縮（STORE）のZIP。PNGはすでに圧縮されているので十分 */
  function makeZip(files) {
    var enc = new TextEncoder(), parts = [], central = [], off = 0, d = new Date();
    var time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    files.forEach(function (f) {
      var nb = enc.encode(f.name), crc = crc32(f.data), size = f.data.length;
      var h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint16(8, 0, true); h.setUint16(10, time, true); h.setUint16(12, date, true);
      h.setUint32(14, crc, true); h.setUint32(18, size, true); h.setUint32(22, size, true); h.setUint16(26, nb.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), nb, f.data);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x800, true); c.setUint16(10, 0, true); c.setUint16(12, time, true); c.setUint16(14, date, true);
      c.setUint32(16, crc, true); c.setUint32(20, size, true); c.setUint32(24, size, true); c.setUint16(28, nb.length, true); c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), nb);
      off += 30 + nb.length + size;
    });
    var cdSize = 0; central.forEach(function (p) { cdSize += p.length; });
    var e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cdSize, true); e.setUint32(16, off, true);
    return new Blob(parts.concat(central, [new Uint8Array(e.buffer)]), { type: 'application/zip' });
  }
  FS.zipWrite = { make: makeZip, md5: md5, crc32: crc32 };

  /* ================= グリフ → PNG ================= */
  var X = { fmt: 'editors', target: 'all', chars: '', dot: 1, emPx: 128, crop: true, color: true, fg: '#000000', bg: '#ffffff', transparent: true, res: 2, naming: 'char', name: '', busy: false };
  var built = false, root;
  var $ = function (s) { return root.querySelector(s); };

  function parseTargets(text) {
    var out = [], seen = new Set();
    function add(cp) { if (FS.validCp(cp) && !seen.has(cp)) { seen.add(cp); out.push(cp); } }
    text.split(/\s+/).forEach(function (tok) {
      if (!tok) return;
      var m = /^(?:u\+|0x)([0-9a-f]{1,6})(?:[-~]((?:u\+|0x)?[0-9a-f]{1,6}))?$/i.exec(tok);
      if (m) {
        var a = parseInt(m[1], 16), b = m[2] ? parseInt(m[2].replace(/^(u\+|0x)/i, ''), 16) : a;
        if (b < a) { var t = a; a = b; b = t; } for (var c = a; c <= b && c - a < 20000; c++) add(c);
      } else Array.from(tok).forEach(function (ch) { add(ch.codePointAt(0)); });
    });
    return out;
  }
  function targets() {
    var P = A.project(), list;
    if (X.target === 'sel') list = A.selected();
    else if (X.target === 'chars') list = parseTargets(X.chars);
    else list = Object.keys(P.glyphs).map(Number);
    return list.filter(function (cp) { var g = P.glyphs[cp]; return g && g.outline && g.outline.length; }).sort(function (a, b) { return a - b; });
  }
  function cssColor(hexs) { return /^#[0-9a-f]{6}$/i.test(hexs) ? hexs : '#000000'; }

  /* 全グリフ共通の縮尺 k（1 unit が何pxか）。すべてが同じドットの大きさのピクセルグリフなら、1ドットを整数pxにして正確に書き出す */
  function scaleFor(list, m) {
    var P = A.project(), unit = null, same = list.length > 0;
    list.forEach(function (cp) {
      var g = P.glyphs[cp];
      if (!(g.mode === 'pixel' && g.data && g.data.rows)) same = false;
      else if (unit === null) unit = g.data.unit; else if (unit !== g.data.unit) same = false;
    });
    if (same && unit) return { k: Math.max(1, Math.round(X.dot)) / unit, exact: true, unit: unit };
    return { k: X.emPx / ((m.ascender - m.descender) || 1), exact: false };
  }
  /* 1つのグリフを描く。{canvas, w, h, cx, cy}（cx,cy は画像の中での原点＝x=0・ベースラインの位置） */
  function renderGlyph(g, m, k) {
    var cv = document.createElement('canvas'), ctx, w, h, cx, cy;
    if (g.mode === 'pixel' && g.data && g.data.rows) {
      var d = g.data, dp = d.unit * k, c0 = 0, r0 = 0, c1 = d.w, r1 = d.h;
      var edge = function (i) { return Math.round(i * dp); };
      if (X.crop) {
        c0 = d.w; r0 = d.h; c1 = 0; r1 = 0;
        for (var y = 0; y < d.h; y++) for (var x = 0; x < d.w; x++) if (d.rows[y].charCodeAt(x) === 49) { if (x < c0) c0 = x; if (x >= c1) c1 = x + 1; if (y < r0) r0 = y; if (y >= r1) r1 = y + 1; }
        if (c1 <= c0) return null;
      }
      w = Math.max(1, edge(c1) - edge(c0)); h = Math.max(1, edge(r1) - edge(r0)); cx = -edge(c0); cy = edge(d.base) - edge(r0);
      cv.width = w; cv.height = h; ctx = cv.getContext('2d');
      if (!X.transparent) { ctx.fillStyle = cssColor(X.bg); ctx.fillRect(0, 0, w, h); }
      var pal = X.color && d.cols && Array.isArray(d.pal) ? d.pal : null;
      for (var j = r0; j < r1; j++) for (var i = c0; i < c1; i++) if (d.rows[j].charCodeAt(i) === 49) {
        var ci = pal ? d.cols[j].charCodeAt(i) - 48 : 0;
        ctx.fillStyle = ci >= 1 && ci <= pal.length ? pal[ci - 1] : cssColor(X.fg);
        var xa = edge(i) - edge(c0), ya = edge(j) - edge(r0); ctx.fillRect(xa, ya, Math.max(1, edge(i + 1) - edge(c0) - xa), Math.max(1, edge(j + 1) - edge(r0) - ya));
      }
      return { canvas: cv, w: w, h: h, cx: cx, cy: cy, dots: true, colored: !!pal };
    }
    var bb = FS.vector.bbox(g.outline); if (!bb) return null;
    var x0, x1, y0, y1, pad = 0;
    if (X.crop) { x0 = bb.minx; x1 = bb.maxx; y0 = bb.miny; y1 = bb.maxy; pad = 1; }
    else { x0 = Math.min(0, bb.minx); x1 = Math.max(g.advance, bb.maxx); y0 = Math.min(m.descender, bb.miny); y1 = Math.max(m.ascender, bb.maxy); }
    cx = Math.round(-x0 * k) + pad; cy = Math.round(y1 * k) + pad;
    w = cx + Math.ceil(x1 * k) + pad; h = cy + Math.ceil(-y0 * k) + pad; w = Math.max(1, w); h = Math.max(1, h);
    cv.width = w; cv.height = h; ctx = cv.getContext('2d');
    if (!X.transparent) { ctx.fillStyle = cssColor(X.bg); ctx.fillRect(0, 0, w, h); }
    var cls = X.color && FS.colorLayers ? FS.colorLayers(g) : null;
    if (cls) cls.forEach(function (L) { ctx.globalAlpha = L.alpha == null ? 1 : L.alpha; ctx.fillStyle = L.color || cssColor(X.fg); FS.pixel.drawOutline(ctx, L.outline, cx, cy, k); });
    else { ctx.fillStyle = cssColor(X.fg); FS.pixel.drawOutline(ctx, g.outline, cx, cy, k); }
    ctx.globalAlpha = 1;
    return { canvas: cv, w: w, h: h, cx: cx, cy: cy, colored: !!cls };
  }
  /* ---- SVG ---- */
  function num2(v) { return String(Math.round(v * 100) / 100); }
  function outlineD(outline, cx, cy, k) {
    var d = [];
    function X_(x) { return num2(cx + x * k); } function Y_(y) { return num2(cy - y * k); }
    outline.forEach(function (c) {
      var N = c.nodes, n = N.length; if (!n) return;
      d.push('M' + X_(N[0].x) + ' ' + Y_(N[0].y));
      var segs = c.closed ? n : n - 1;
      for (var i = 0; i < segs; i++) {
        var a = N[i], b = N[(i + 1) % n];
        if (a.ox != null || b.ix != null) d.push('C' + X_(a.ox != null ? a.ox : a.x) + ' ' + Y_(a.oy != null ? a.oy : a.y) + ' ' + X_(b.ix != null ? b.ix : b.x) + ' ' + Y_(b.iy != null ? b.iy : b.y) + ' ' + X_(b.x) + ' ' + Y_(b.y));
        else if (!(c.closed && i === n - 1)) d.push('L' + X_(b.x) + ' ' + Y_(b.y));
      }
      if (c.closed) d.push('Z');
    });
    return d.join('');
  }
  /* 1つのグリフをSVGにする。{svg, w, h, cx, cy}（原点の意味はPNGと同じ） */
  function renderSvg(g, m, k) {
    var bb = FS.vector.bbox(g.outline); if (!bb) return null;
    var x0, x1, y0, y1;
    if (X.crop) { x0 = bb.minx; x1 = bb.maxx; y0 = bb.miny; y1 = bb.maxy; }
    else { x0 = Math.min(0, bb.minx); x1 = Math.max(g.advance, bb.maxx); y0 = Math.min(m.descender, bb.miny); y1 = Math.max(m.ascender, bb.maxy); }
    var cx = -x0 * k, cy = y1 * k, w = (x1 - x0) * k, h = (y1 - y0) * k;
    if (!(w > 0) || !(h > 0)) return null;
    var cls = X.color && FS.colorLayers ? FS.colorLayers(g) : null, fg = cssColor(X.fg), body = '';
    if (cls) cls.forEach(function (L) { body += '<path fill="' + (L.color && /^#[0-9a-f]{6}$/i.test(L.color) ? L.color : fg) + '"' + (L.alpha != null && L.alpha < 1 ? ' fill-opacity="' + L.alpha + '"' : '') + ' d="' + outlineD(L.outline, cx, cy, k) + '"/>'; });
    else body = '<path fill="' + fg + '" d="' + outlineD(g.outline, cx, cy, k) + '"/>';
    var bg = X.transparent ? '' : '<rect width="100%" height="100%" fill="' + cssColor(X.bg) + '"/>';
    var svg = '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="' + num2(w) + '" height="' + num2(h) + '" viewBox="0 0 ' + num2(w) + ' ' + num2(h) + '">' + bg + body + '</svg>\n';
    return { svg: svg, w: Math.round(w * 100) / 100, h: Math.round(h * 100) / 100, cx: Math.round(cx * 100) / 100, cy: Math.round(cy * 100) / 100 };
  }
  function toPng(cv) {
    return new Promise(function (res, rej) {
      cv.toBlob(function (b) { if (!b) { rej(new Error('PNGを作れませんでした')); return; } b.arrayBuffer().then(function (ab) { res(new Uint8Array(ab)); }); }, 'image/png');
    });
  }
  function safeName(ch, cp, mode) {
    var bad = /[\\/:*?"<>|\u0000-\u001f]/.test(ch) || /^[. ]|[. ]$/.test(ch) || ch === ' ';
    var code = 'U+' + hex(cp);
    if (mode === 'code' || bad) return code;
    if (mode === 'both') return ch + '_' + code;
    return ch;
  }

  /* ================= 書き出し ================= */
  async function run() {
    if (X.busy) return;
    var P = A.project(), list = targets(), m = P.metrics;
    if (!list.length) { A.toast('書き出せるグリフがありません（描画データのあるグリフが対象です）', true); return; }
    X.busy = true; $('[data-xa=go]').disabled = true;
    try {
      var name = (X.name || P.name || 'font').replace(/[\\/:*?"<>|]/g, '_'), items = [], skipped = 0, sc = scaleFor(list, m);
      for (var i = 0; i < list.length; i++) {
        var cp = list[i], g = P.glyphs[cp], isSvg = X.fmt === 'svg', r = isSvg ? renderSvg(g, m, sc.k) : renderGlyph(g, m, sc.k);
        if (!r) { skipped++; continue; }
        items.push({ cp: cp, ch: String.fromCodePoint(cp), r: r, png: isSvg ? null : await toPng(r.canvas), svg: isSvg ? new TextEncoder().encode(r.svg) : null });
        if (i % 25 === 0) { setStatus('画像を作っています… ' + (i + 1) + '/' + list.length); await new Promise(function (res) { setTimeout(res, 0); }); }
      }
      if (!items.length) { A.toast('書き出せる画像がありませんでした', true); return; }
      var files = [], ext = 'zip', usedLower = new Set(), res = X.res;
      function uniqueName(base, suffix) {
        var n = base, k = 2; while (usedLower.has((n + suffix).toLowerCase())) n = base + '_' + (k++);
        usedLower.add((n + suffix).toLowerCase()); return n + suffix;
      }
      if (X.fmt === 'png' || X.fmt === 'svg') {
        var sfx = X.fmt === 'svg' ? '.svg' : '.png';
        items.forEach(function (it) { files.push({ name: uniqueName(safeName(it.ch, it.cp, X.naming), sfx), data: it.png || it.svg }); });
        var coords = items.map(function (it, ix) { return { char: it.ch, code: 'U+' + hex(it.cp), file: files[ix].name, width: it.r.w, height: it.r.h, originX: it.r.cx, originY: it.r.cy }; });
        files.push({ name: 'coordinates.json', data: new TextEncoder().encode(JSON.stringify({ format: 'FontStudio-glyph-images', imageType: X.fmt, unitsPerEm: m.upm, ascender: m.ascender, descender: m.descender, glyphs: coords }, null, 1)) });
      } else if (X.fmt === 'editors') {
        var costumes = items.map(function (it, ix) {
          var file = 'costume_' + ('00' + (ix + 1)).slice(-3) + '.png';
          files.push({ name: file, data: it.png });
          return { id: 'c' + ('00' + (ix + 1)).slice(-3), index: ix, name: it.ch, file: file, format: 'png', type: 'bitmap', width: it.r.w, height: it.r.h, rotationCenterX: it.r.cx, rotationCenterY: it.r.cy, bitmapResolution: res };
        });
        var man = { format: 'EditorS-costumes', version: 1, app: 'EditorS', exportedAt: new Date().toISOString(), sprite: { name: name, stage: false, currentCostume: 0 }, costumes: costumes };
        files.unshift({ name: 'manifest.json', data: new TextEncoder().encode(JSON.stringify(man, null, 2)) });
      } else {
        ext = 'sprite3'; var assets = new Map(), cos = [];
        items.forEach(function (it) {
          var id = md5(it.png), md5ext = id + '.png';
          if (!assets.has(id)) { assets.set(id, true); files.push({ name: md5ext, data: it.png }); }
          cos.push({ name: it.ch, bitmapResolution: res, dataFormat: 'png', assetId: id, md5ext: md5ext, rotationCenterX: it.r.cx, rotationCenterY: it.r.cy });
        });
        var sj = { isStage: false, name: name, variables: {}, lists: {}, broadcasts: {}, blocks: {}, comments: {}, currentCostume: 0, costumes: cos, sounds: [], volume: 100, visible: true, x: 0, y: 0, size: 100, direction: 90, draggable: false, rotationStyle: 'all around' };
        files.unshift({ name: 'sprite.json', data: new TextEncoder().encode(JSON.stringify(sj)) });
      }
      setStatus('ZIPにまとめています…');
      var blob = makeZip(files);
      // 検証：書き出したZIPを読み戻して、ファイル数と目次を確認する
      var back = FS.zip.parse(await blob.arrayBuffer());
      if (back.length !== files.length) throw new Error('書き出したZIPの検証に失敗しました（ファイル数が一致しません）');
      if (X.send) {
        // コスチューム画面へ切り替えてから、追加先(現在のスプライト/新しいスプライト)を選んでもらう
        var p = window.parent; p.PaintNav.go('costume'); p.CEIO.czin(new p.File([blob], name + '.zip'));
        return;
      }
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name + '.' + ext;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
      A.toast(items.length + '字を書き出しました（' + name + '.' + ext + '／' + (blob.size / 1024).toFixed(0) + 'KB）' + (skipped ? '／空の ' + skipped + '字は除く' : ''));
    } catch (e) { A.toast('書き出せませんでした: ' + (e && e.message), true); }
    finally { X.busy = false; setStatus(''); var b = $('[data-xa=go]'); if (b) b.disabled = false; update(); }
  }
  function setStatus(t) { var e = $('#xStatus'); if (e) e.textContent = t; }

  /* ================= 画面 ================= */
  var pvTok = 0;
  function update() {
    if (!built) return;
    var list = targets(); $('#xCount').textContent = list.length.toLocaleString() + '字を書き出します（描画データのあるグリフが対象）';
    $('[data-xa=go]').disabled = X.busy || !list.length;
    $('#xRowChars').hidden = X.target !== 'chars'; $('#xRowName').hidden = X.fmt !== 'png' && X.fmt !== 'svg'; $('#xRowRes').hidden = X.fmt === 'png' || X.fmt === 'svg';
    $('#xRowBg').hidden = X.transparent;
    var h = { editors: 'manifest.json と costume_001.png… を入れたZIP。コスチューム名＝文字、回転中心＝座標です。EditorSのコスチュームとして読み込めます。', sprite3: 'sprite.json と、画像（ファイル名はMD5）を入れた .sprite3。Scratchにスプライトとして読み込めます。コスチューム名＝文字、回転中心＝座標です。', png: '文字をファイル名にしたPNGと、座標を書いた coordinates.json を入れたZIP。', svg: '文字をファイル名にしたSVG（拡大しても荒れないベクター画像）と、座標を書いた coordinates.json を入れたZIP。ピクセルのグリフも、ドットの角を保った図形として書き出します。' }[X.fmt];
    var si = list.length ? scaleFor(list, A.project().metrics) : null;
    $('#xFmtHelp').textContent = h + (si ? (si.exact ? '\n縮尺: すべて同じドットの大きさのピクセルグリフなので、1ドット＝' + Math.round(X.dot) + 'px（そのまま）で書き出します。' : '\n縮尺: ベクターや大きさの違うグリフがあるため、字の枠の高さ ' + X.emPx + 'px に合わせて書き出します。') : '');
    paintPreview(list);
  }
  function paintPreview(list) {
    var cvp = $('#xPv'), tok = ++pvTok, P = A.project(), dpr = window.devicePixelRatio || 1, W = 260, H = 260, ctx = cvp.getContext('2d');
    cvp.style.width = W + 'px'; cvp.style.height = H + 'px'; cvp.width = W * dpr; cvp.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var cs = getComputedStyle(document.documentElement), muted = cs.getPropertyValue('--muted').trim(), guide = cs.getPropertyValue('--guide').trim();
    ctx.clearRect(0, 0, W, H);
    // 市松模様（透明の確認用）
    for (var yy = 0; yy < H; yy += 10) for (var xx = 0; xx < W; xx += 10) { ctx.fillStyle = ((xx + yy) / 10) % 2 ? '#e4e8ee' : '#f6f8fb'; ctx.fillRect(xx, yy, 10, 10); }
    if (!list.length) { ctx.fillStyle = muted; ctx.font = '12px sans-serif'; ctx.fillText('プレビューする文字がありません', 12, 24); return; }
    var cp = list[0], g = P.glyphs[cp], r = renderGlyph(g, P.metrics, scaleFor(list, P.metrics).k); if (!r || tok !== pvTok) return;
    var sc = Math.max(1, Math.floor(Math.min((W - 30) / r.w, (H - 30) / r.h, 16))); if (r.w * sc > W - 20) sc = Math.min((W - 20) / r.w, (H - 20) / r.h);
    var ox = (W - r.w * sc) / 2, oy = (H - r.h * sc) / 2; ctx.imageSmoothingEnabled = !r.dots;
    ctx.drawImage(r.canvas, ox, oy, r.w * sc, r.h * sc);
    ctx.strokeStyle = guide; ctx.lineWidth = 1; ctx.beginPath();
    var px = ox + r.cx * sc, py = oy + r.cy * sc; ctx.moveTo(px - 8, py); ctx.lineTo(px + 8, py); ctx.moveTo(px, py - 8); ctx.lineTo(px, py + 8); ctx.stroke();
    ctx.fillStyle = muted; ctx.font = '11px sans-serif'; ctx.fillText('「' + String.fromCodePoint(cp) + '」 ' + r.w + '×' + r.h + 'px／座標 X ' + r.cx + ' Y ' + r.cy + '（十字が原点）', 8, H - 6);
  }
  function build() {
    root = document.getElementById('v-imgexport');
    root.innerHTML =
      '<div class="settings"><h2>グリフを画像（PNG・SVG）で書き出す</h2>' +
      '<p class="help">フォントに入っている文字を、画像（PNGまたはSVG）にして書き出します。座標（原点の位置）も一緒に書き出すので、「ZIP読込」タブで読み込み直すと、元の位置のまま戻せます。</p>' +
      '<div class="grid2"><label><span>書き出す形式</span><select id="xFmt"><option value="editors">EditorSのコスチュームZIP</option><option value="sprite3">Scratchのスプライト（.sprite3）</option><option value="png">PNGだけのZIP（ファイル名＝文字）</option><option value="svg">SVGだけのZIP（ファイル名＝文字）</option></select></label>' +
      '<label><span>対象のグリフ</span><select id="xTarget"><option value="all">描画データのあるすべてのグリフ</option><option value="sel">グリフ一覧で選択中のグリフ</option><option value="chars">文字・コードを指定</option></select></label></div>' +
      '<p id="xFmtHelp" class="help"></p>' +
      '<label id="xRowChars" hidden><span>文字（そのまま並べる）やコード（U+3042 / U+4E00-4E2F）を空白で区切って入力</span><input type="text" id="xChars" placeholder="あいう U+30A2-30AA"></label>' +
      '<label><span>名前（スプライト名・ZIPの名前）</span><input type="text" id="xName" placeholder="フォント名が使われます"></label>' +
      '<h2>画像の作り方</h2><div class="grid2">' +
      '<label><span>ピクセルのグリフ: 1ドットを何pxにするか（SVGでは図形の大きさの基準）</span><input type="number" id="xDot" min="1" max="64" value="1"></label>' +
      '<label><span>ベクターのグリフ: 字の枠（アセンダー〜ディセンダー）の高さ（px）</span><input type="number" id="xEm" min="8" max="2048" value="128"></label>' +
      '<label id="xRowRes"><span>bitmapResolution（Scratchの解像度）</span><select id="xRes"><option value="2">2（Scratchの標準）</option><option value="1">1</option></select></label>' +
      '<label id="xRowName"><span>ファイル名の付け方</span><select id="xNaming"><option value="char">文字（使えない文字はU+コード）</option><option value="code">U+コード</option><option value="both">文字_U+コード</option></select></label></div>' +
      '<label class="inline"><input type="checkbox" id="xCrop" checked> 字の部分だけを切り出す（原点の座標で位置を保つ）</label>' +
      '<label class="inline"><input type="checkbox" id="xColor" checked> カラーのグリフ（色つきピクセル・色レイヤー）は色つきで書き出す。オフなら下の文字色の単色</label>' +
      '<div class="grid2"><label><span>文字色</span><input type="color" id="xFg" value="#000000"></label>' +
      '<div><label class="inline"><input type="checkbox" id="xTrans" checked> 背景を透明にする</label><label id="xRowBg"><span>背景色</span><input type="color" id="xBg" value="#ffffff"></label></div></div>' +
      '<h2>プレビュー</h2><canvas id="xPv" class="ipv"></canvas>' +
      '<p id="xCount" class="help"></p><div class="row"><button data-xa="go" class="primary">書き出す</button><button data-xa="send">コスチュームエディターへ送る</button><span id="xStatus" class="help"></span></div>' +
      '<p class="help">この書き出しは画像用です。フォントファイル（TTF・OTF・WOFF・WOFF2）の書き出しは、別の機能として用意します。</p></div>';
    var on = function (id, ev, fn) { $(id).addEventListener(ev, fn); };
    on('#xFmt', 'change', function (e) { X.fmt = e.target.value; update(); });
    on('#xTarget', 'change', function (e) { X.target = e.target.value; update(); });
    on('#xChars', 'input', function (e) { X.chars = e.target.value; update(); });
    on('#xName', 'input', function (e) { X.name = e.target.value.trim(); });
    on('#xDot', 'change', function (e) { X.dot = Math.max(1, Math.min(64, Math.round(Number(e.target.value)) || 1)); e.target.value = X.dot; update(); });
    on('#xEm', 'change', function (e) { X.emPx = Math.max(8, Math.min(2048, Math.round(Number(e.target.value)) || 128)); e.target.value = X.emPx; update(); });
    on('#xRes', 'change', function (e) { X.res = +e.target.value; });
    on('#xNaming', 'change', function (e) { X.naming = e.target.value; });
    on('#xCrop', 'change', function (e) { X.crop = e.target.checked; update(); });
    on('#xColor', 'change', function (e) { X.color = e.target.checked; update(); });
    on('#xFg', 'change', function (e) { X.fg = e.target.value; update(); });
    on('#xBg', 'change', function (e) { X.bg = e.target.value; update(); });
    on('#xTrans', 'change', function (e) { X.transparent = e.target.checked; update(); });
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-xa=go],[data-xa=send]'); if (!b || b.disabled || X.busy) return;
      X.send = b.dataset.xa === 'send';
      if (X.send) {
        var io = null; try { io = window.parent !== window && window.parent.CEIO; } catch (err) {}
        if (!io || !io.czin) return A.toast('EditorSを公開先やローカルサーバーで開き、その中の「Font」から使ってください', true);
        X.fmt = 'editors'; $('#xFmt').value = 'editors'; update();
      }
      run();
    });
    built = true;
  }
  function show() {
    if (!built) build();
    if (!X.name) $('#xName').placeholder = A.project().name;
    update();
  }
  FS.ImageExport = { init: function (app) { A = app; }, show: show, hide: function () { }, reset: function () { }, _md5: md5, _makeZip: makeZip };
})();

/* ============================================================
 * ===== ファイル: font-builder.js (元 fontstudio-font-builder.js) =====
 * ============================================================ */
;/* Font Studio — font-builder.js : Phase 6 フォントファイル生成エンジン（DOM非依存）
   TTF(glyf) / OTF(CFF) / WOFF(zlib) / WOFF2(Brotli) を実データとして生成し、読み戻して検証する。 */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis;
  var FS = root.FS = root.FS || {};

  /* ================= バイト書き込み ================= */
  function Writer(n) { this.b = new Uint8Array(n || 1024); this.n = 0; }
  Writer.prototype.need = function (k) {
    if (this.n + k > this.b.length) {
      var nb = new Uint8Array(Math.max(this.b.length * 2, this.n + k));
      nb.set(this.b.subarray(0, this.n)); this.b = nb;
    }
  };
  Writer.prototype.u8 = function (v) { this.need(1); this.b[this.n++] = v & 255; return this; };
  Writer.prototype.u16 = function (v) { this.need(2); this.b[this.n++] = (v >> 8) & 255; this.b[this.n++] = v & 255; return this; };
  Writer.prototype.i16 = function (v) { return this.u16(v & 0xFFFF); };
  Writer.prototype.off16 = function (v) { if (v > 65535 || v < 0) throw new Error('テーブル内のオフセットが16bitを超えました（データが大きすぎます）'); return this.u16(v); };
  Writer.prototype.u32 = function (v) { this.need(4); this.b[this.n++] = (v >>> 24) & 255; this.b[this.n++] = (v >>> 16) & 255; this.b[this.n++] = (v >>> 8) & 255; this.b[this.n++] = v & 255; return this; };
  Writer.prototype.i32 = function (v) { return this.u32(v >>> 0); };
  Writer.prototype.tag = function (s) { for (var i = 0; i < 4; i++) this.u8(s.charCodeAt(i) || 32); return this; };
  Writer.prototype.bytes = function (a) { this.need(a.length); this.b.set(a, this.n); this.n += a.length; return this; };
  Writer.prototype.pad = function (m) { while (this.n % m) this.u8(0); return this; };
  Writer.prototype.out = function () { return this.b.slice(0, this.n); };
  function lg2(n) { return 31 - Math.clz32(n); }
  function longDate(ms) { var s = Math.floor(ms / 1000) + 2082844800; return [Math.floor(s / 4294967296), s >>> 0]; }
  function fixed(v) { return Math.round(v * 65536); }
  function checksum(a) {
    var s = 0, n = a.length, i = 0;
    for (; i + 3 < n; i += 4) s = (s + ((a[i] << 24 | a[i + 1] << 16 | a[i + 2] << 8 | a[i + 3]) >>> 0)) >>> 0;
    if (i < n) { var v = 0; for (var k = 0; k < 4; k++) v = (v << 8 | (i + k < n ? a[i + k] : 0)) >>> 0; s = (s + v) >>> 0; }
    return s;
  }
  function utf16be(s) { var w = new Writer(s.length * 2 + 2); for (var i = 0; i < s.length; i++) w.u16(s.charCodeAt(i)); return w.out(); }
  function asciiOnly(s) { return /^[\x20-\x7E]*$/.test(s); }

  /* ================= 輪郭の前処理 ================= */
  /* 輪郭（ノード列）→ 線分・3次ベジェのリスト */
  function segsOf(c) {
    var N = c.nodes, n = N.length, out = [];
    if (n < 2) return out;
    for (var i = 0; i < n; i++) {
      var a = N[i], b = N[(i + 1) % n];
      var curve = a.ox != null || b.ix != null;
      if (curve) {
        out.push({ c: true, x0: a.x, y0: a.y, x1: a.ox != null ? a.ox : a.x, y1: a.oy != null ? a.oy : a.y, x2: b.ix != null ? b.ix : b.x, y2: b.iy != null ? b.iy : b.y, x3: b.x, y3: b.y });
      } else if (a.x !== b.x || a.y !== b.y) out.push({ c: false, x0: a.x, y0: a.y, x3: b.x, y3: b.y });
    }
    return out;
  }
  function reverseSegs(s) {
    return s.slice().reverse().map(function (g) {
      return g.c ? { c: true, x0: g.x3, y0: g.y3, x1: g.x2, y1: g.y2, x2: g.x1, y2: g.y1, x3: g.x0, y3: g.y0 }
        : { c: false, x0: g.x3, y0: g.y3, x3: g.x0, y3: g.y0 };
    });
  }
  /* 3次ベジェ → 2次ベジェ列（許容誤差 tol）。out に {cx,cy,x,y} を追加 */
  function cubicToQuads(g, tol, out) {
    var dx = g.x3 - 3 * g.x2 + 3 * g.x1 - g.x0, dy = g.y3 - 3 * g.y2 + 3 * g.y1 - g.y0;
    var d = Math.sqrt(dx * dx + dy * dy);
    var n = Math.max(1, Math.min(32, Math.ceil(Math.cbrt((Math.sqrt(3) / 36) * d / Math.max(tol, 0.01)))));
    function pt(t) {
      var u = 1 - t;
      return [u * u * u * g.x0 + 3 * u * u * t * g.x1 + 3 * u * t * t * g.x2 + t * t * t * g.x3,
        u * u * u * g.y0 + 3 * u * u * t * g.y1 + 3 * u * t * t * g.y2 + t * t * t * g.y3];
    }
    function dv(t) {
      var u = 1 - t;
      return [3 * (u * u * (g.x1 - g.x0) + 2 * u * t * (g.x2 - g.x1) + t * t * (g.x3 - g.x2)),
        3 * (u * u * (g.y1 - g.y0) + 2 * u * t * (g.y2 - g.y1) + t * t * (g.y3 - g.y2))];
    }
    for (var i = 0; i < n; i++) {
      var t0 = i / n, t1 = (i + 1) / n, h = (t1 - t0) / 3;
      var q0 = pt(t0), q3 = i === n - 1 ? [g.x3, g.y3] : pt(t1), d0 = dv(t0), d1 = dv(t1);
      var q1 = [q0[0] + h * d0[0], q0[1] + h * d0[1]], q2 = [q3[0] - h * d1[0], q3[1] - h * d1[1]];
      out.push({ cx: (3 * q1[0] - q0[0] + 3 * q2[0] - q3[0]) / 4, cy: (3 * q1[1] - q0[1] + 3 * q2[1] - q3[1]) / 4, x: q3[0], y: q3[1] });
    }
  }

  /* グリフ1つ分の TrueType 点列（整数座標） */
  function ttContours(outline, tol) {
    var res = [];
    (outline || []).forEach(function (c) {
      var segs = segsOf(c); if (!segs.length) return;
      var pts = [{ x: Math.round(segs[0].x0), y: Math.round(segs[0].y0), on: 1 }];
      segs.forEach(function (g) {
        if (!g.c) pts.push({ x: Math.round(g.x3), y: Math.round(g.y3), on: 1 });
        else {
          var q = []; cubicToQuads(g, tol, q);
          q.forEach(function (e) { pts.push({ x: Math.round(e.cx), y: Math.round(e.cy), on: 0 }); pts.push({ x: Math.round(e.x), y: Math.round(e.y), on: 1 }); });
        }
      });
      var l = pts[pts.length - 1];
      if (l.on && l.x === pts[0].x && l.y === pts[0].y) pts.pop();
      var cl = [];
      pts.forEach(function (p) { var q = cl[cl.length - 1]; if (q && q.on && p.on && q.x === p.x && q.y === p.y) return; cl.push(p); });
      while (cl.length > 1 && cl[0].on && cl[cl.length - 1].on && cl[0].x === cl[cl.length - 1].x && cl[0].y === cl[cl.length - 1].y) cl.pop();
      if (cl.length >= 3) res.push(cl);
    });
    return res;
  }

  /* ================= glyf ================= */
  function encodeGlyf(contours) {
    if (!contours.length) return { data: new Uint8Array(0), bb: null, pts: 0 };
    var xMin = 1e9, yMin = 1e9, xMax = -1e9, yMax = -1e9, total = 0;
    contours.forEach(function (c) { c.forEach(function (p) { total++; if (p.x < xMin) xMin = p.x; if (p.x > xMax) xMax = p.x; if (p.y < yMin) yMin = p.y; if (p.y > yMax) yMax = p.y; }); });
    if (xMin < -32768 || yMin < -32768 || xMax > 32767 || yMax > 32767) throw new Error('座標が範囲外です（±32767）');
    var w = new Writer(64 + total * 6);
    w.i16(contours.length).i16(xMin).i16(yMin).i16(xMax).i16(yMax);
    var end = -1; contours.forEach(function (c) { end += c.length; w.u16(end); });
    w.u16(0);
    var flags = [], xs = [], ys = [], px = 0, py = 0, first = true;
    contours.forEach(function (c) {
      c.forEach(function (p) {
        var dx = p.x - px, dy = p.y - py, f = p.on ? 1 : 0;
        if (first) { f |= 0x40; first = false; } /* OVERLAP_SIMPLE */
        if (dx === 0) f |= 0x10; else if (dx >= -255 && dx <= 255) { f |= 0x02; if (dx > 0) f |= 0x10; xs.push(Math.abs(dx), 1); } else xs.push(dx, 2);
        if (dy === 0) f |= 0x20; else if (dy >= -255 && dy <= 255) { f |= 0x04; if (dy > 0) f |= 0x20; ys.push(Math.abs(dy), 1); } else ys.push(dy, 2);
        flags.push(f); px = p.x; py = p.y;
      });
    });
    for (var i = 0; i < flags.length;) {
      var f = flags[i], r = 0;
      while (i + r + 1 < flags.length && flags[i + r + 1] === f && r < 255) r++;
      if (r > 0) { w.u8(f | 8); w.u8(r); i += r + 1; } else { w.u8(f); i++; }
    }
    for (i = 0; i < xs.length; i += 2) { if (xs[i + 1] === 1) w.u8(xs[i]); else w.i16(xs[i]); }
    for (i = 0; i < ys.length; i += 2) { if (ys[i + 1] === 1) w.u8(ys[i]); else w.i16(ys[i]); }
    w.pad(4);
    return { data: w.out(), bb: [xMin, yMin, xMax, yMax], pts: total };
  }

  /* ================= CFF (Type 2) ================= */
  function cffNum(w, v) {
    v = Math.round(v);
    if (v >= -107 && v <= 107) w.u8(v + 139);
    else if (v >= 108 && v <= 1131) { v -= 108; w.u8((v >> 8) + 247); w.u8(v & 255); }
    else if (v >= -1131 && v <= -108) { v = -v - 108; w.u8((v >> 8) + 251); w.u8(v & 255); }
    else if (v >= -32768 && v <= 32767) { w.u8(28); w.i16(v); }
    else throw new Error('CFFの座標が範囲外です');
  }
  function charString(outline, adv, defW, nomW) {
    var w = new Writer(64), pendW = adv !== defW ? adv - nomW : null, cx = 0, cy = 0, any = false;
    var xMin = 1e9, yMin = 1e9, xMax = -1e9, yMax = -1e9;
    function widthArg() { if (pendW !== null) { cffNum(w, pendW); pendW = null; } }
    (outline || []).forEach(function (c) {
      var segs = segsOf(c); if (segs.length < 1) return;
      segs = reverseSegs(segs); /* CFFは外側が反時計回り */
      var sx = Math.round(segs[0].x0), sy = Math.round(segs[0].y0);
      var last = segs.length - 1, cnt = 0;
      var ops = [];
      segs.forEach(function (g, i) {
        if (g.c) ops.push({ c: true, a: [Math.round(g.x1), Math.round(g.y1), Math.round(g.x2), Math.round(g.y2), Math.round(g.x3), Math.round(g.y3)] });
        else {
          var ex = Math.round(g.x3), ey = Math.round(g.y3);
          if (i === last && ex === sx && ey === sy) return;
          ops.push({ c: false, a: [ex, ey] });
        }
      });
      if (ops.length < 2 && !(ops.length === 1 && ops[0].c)) return;
      any = true;
      widthArg(); cffNum(w, sx - cx); cffNum(w, sy - cy); w.u8(21); cx = sx; cy = sy;
      var upd = function (x, y) { if (x < xMin) xMin = x; if (x > xMax) xMax = x; if (y < yMin) yMin = y; if (y > yMax) yMax = y; };
      upd(sx, sy);
      for (var i = 0; i < ops.length;) {
        var o = ops[i], j = i;
        if (!o.c) {
          while (j < ops.length && !ops[j].c && j - i < 24) { var p = ops[j].a; cffNum(w, p[0] - cx); cffNum(w, p[1] - cy); cx = p[0]; cy = p[1]; upd(cx, cy); j++; }
          w.u8(5);
        } else {
          while (j < ops.length && ops[j].c && j - i < 8) {
            var q = ops[j].a;
            cffNum(w, q[0] - cx); cffNum(w, q[1] - cy); cffNum(w, q[2] - q[0]); cffNum(w, q[3] - q[1]); cffNum(w, q[4] - q[2]); cffNum(w, q[5] - q[3]);
            upd(q[0], q[1]); upd(q[2], q[3]); upd(q[4], q[5]); cx = q[4]; cy = q[5]; j++;
          }
          w.u8(8);
        }
        i = j;
      }
    });
    widthArg(); w.u8(14);
    return { data: w.out(), bb: any ? [xMin, yMin, xMax, yMax] : null };
  }
  function cffIndex(items) {
    var n = items.length; if (!n) return new Uint8Array([0, 0]);
    var total = 1; items.forEach(function (a) { total += a.length; });
    var os = total < 256 ? 1 : total < 65536 ? 2 : total < 16777216 ? 3 : 4;
    var w = new Writer(total + (n + 1) * os + 8); w.u16(n); w.u8(os);
    var off = 1; function wo(v) { for (var k = os - 1; k >= 0; k--) w.u8((v >>> (8 * k)) & 255); }
    wo(off); items.forEach(function (a) { off += a.length; wo(off); });
    items.forEach(function (a) { w.bytes(a); });
    return w.out();
  }
  function dictInt(w, v) { w.u8(29); w.i32(v); }
  function dictReal(w, v) {
    var s = v.toFixed(12).replace(/0+$/, '').replace(/\.$/, ''), nib = [];
    for (var i = 0; i < s.length; i++) { var ch = s[i]; nib.push(ch === '.' ? 10 : ch === '-' ? 14 : +ch); }
    nib.push(15); if (nib.length % 2) nib.push(15);
    w.u8(30); for (i = 0; i < nib.length; i += 2) w.u8(nib[i] << 4 | nib[i + 1]);
  }
  function ascii(s) { var a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i) & 127; return a; }

  function buildCFF(G, info) {
    var n = G.length, defW = info.defaultWidth;
    var css = G.map(function (g) { return charString(g.outline, g.adv, defW, defW); });
    css.forEach(function (c, i) { G[i].bb = c.bb; });
    var strs = [ascii(info.version), ascii(info.fullName), ascii(info.familyName)];
    var sidV = 391, sidF = 392, sidFam = 393;
    for (var i = 1; i < n; i++) strs.push(ascii(G[i].name));
    var nameIdx = cffIndex([ascii(info.psName)]), strIdx = cffIndex(strs), gsub = new Uint8Array([0, 0]);
    var csIdx = cffIndex(css.map(function (c) { return c.data; }));
    var cw = new Writer(2 + 2 * n); cw.u8(0); for (i = 1; i < n; i++) cw.u16(391 + 2 + i);
    var charset = cw.out();
    var pw = new Writer(32); dictInt(pw, defW); pw.u8(20); dictInt(pw, defW); pw.u8(21);
    var priv = pw.out();
    function topDict(csOff, chOff, prOff) {
      var w = new Writer(96);
      dictInt(w, sidV); w.u8(0); dictInt(w, sidF); w.u8(2); dictInt(w, sidFam); w.u8(3);
      var bb = info.bbox; dictInt(w, bb[0]); dictInt(w, bb[1]); dictInt(w, bb[2]); dictInt(w, bb[3]); w.u8(5);
      if (info.upm !== 1000) { dictReal(w, 1 / info.upm); w.u8(139); w.u8(139); dictReal(w, 1 / info.upm); w.u8(139); w.u8(139); w.u8(12); w.u8(7); }
      dictInt(w, chOff); w.u8(15); dictInt(w, csOff); w.u8(17); dictInt(w, priv.length); dictInt(w, prOff); w.u8(18);
      return w.out();
    }
    var hdr = new Uint8Array([1, 0, 4, 4]);
    var t0 = cffIndex([topDict(0, 0, 0)]).length;
    var base = 4 + nameIdx.length + t0 + strIdx.length + gsub.length;
    var chOff = base, csOff = chOff + charset.length, prOff = csOff + csIdx.length;
    var topIdx = cffIndex([topDict(csOff, chOff, prOff)]);
    var w = new Writer(prOff + priv.length + 16);
    w.bytes(hdr).bytes(nameIdx).bytes(topIdx).bytes(strIdx).bytes(gsub).bytes(charset).bytes(csIdx).bytes(priv);
    return w.out();
  }

  /* ================= cmap / name / OS/2 など ================= */
  function buildCmap(map) { /* map: [[cp,gid],...] cp昇順 */
    var bmp = map.filter(function (e) { return e[0] <= 0xFFFF; }), wide = map.some(function (e) { return e[0] > 0xFFFF; });
    function fmt4() {
      var segs = [], i = 0;
      while (i < bmp.length) {
        var j = i; while (j + 1 < bmp.length && bmp[j + 1][0] === bmp[j][0] + 1 && bmp[j + 1][1] === bmp[j][1] + 1) j++;
        segs.push([bmp[i][0], bmp[j][0], (bmp[i][1] - bmp[i][0]) & 0xFFFF]); i = j + 1;
      }
      segs.push([0xFFFF, 0xFFFF, 1]);
      var sc = segs.length; if (16 + sc * 8 > 65535) return null;
      var w = new Writer(16 + sc * 8); w.u16(4).u16(16 + sc * 8).u16(0).u16(sc * 2);
      var sr = 2 * Math.pow(2, lg2(sc)); w.u16(sr).u16(lg2(sc)).u16(sc * 2 - sr);
      segs.forEach(function (s) { w.u16(s[1]); }); w.u16(0);
      segs.forEach(function (s) { w.u16(s[0]); });
      segs.forEach(function (s) { w.u16(s[2]); });
      segs.forEach(function () { w.u16(0); });
      return w.out();
    }
    function fmt12() {
      var gr = [], i = 0;
      while (i < map.length) {
        var j = i; while (j + 1 < map.length && map[j + 1][0] === map[j][0] + 1 && map[j + 1][1] === map[j][1] + 1) j++;
        gr.push([map[i][0], map[j][0], map[i][1]]); i = j + 1;
      }
      var w = new Writer(16 + gr.length * 12); w.u16(12).u16(0).u32(16 + gr.length * 12).u32(0).u32(gr.length);
      gr.forEach(function (g) { w.u32(g[0]).u32(g[1]).u32(g[2]); });
      return w.out();
    }
    var t4 = bmp.length || !wide ? fmt4() : null, t12 = (wide || !t4) ? fmt12() : null;
    var recs = [];
    if (t4) { recs.push([0, 3, t4]); recs.push([3, 1, t4]); }
    if (t12) { recs.push([0, 4, t12]); recs.push([3, 10, t12]); }
    recs.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    var off = 4 + recs.length * 8, offs = new Map(), w = new Writer(off + 4096);
    w.u16(0).u16(recs.length);
    recs.forEach(function (r) { if (!offs.has(r[2])) { offs.set(r[2], off); off += r[2].length; } w.u16(r[0]).u16(r[1]).u32(offs.get(r[2])); });
    var done = new Set(); recs.forEach(function (r) { if (!done.has(r[2])) { done.add(r[2]); w.bytes(r[2]); } });
    return w.out();
  }
  function buildName(recs) { /* recs: [{id,text}] */
    var list = [];
    recs.forEach(function (r) {
      if (!r.text) return;
      list.push([3, 1, 0x409, r.id, utf16be(r.text)]);
      if (asciiOnly(r.text)) list.push([1, 0, 0, r.id, ascii(r.text)]);
    });
    list.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3]; });
    var sOff = 6 + list.length * 12, w = new Writer(sOff + 1024); w.u16(0).u16(list.length).u16(sOff);
    var off = 0; list.forEach(function (e) { w.u16(e[0]).u16(e[1]).u16(e[2]).u16(e[3]).u16(e[4].length).u16(off); off += e[4].length; });
    list.forEach(function (e) { w.bytes(e[4]); });
    return w.out();
  }
  var UNI_RANGES = [[0x20, 0x7E, 0], [0xA0, 0xFF, 1], [0x100, 0x17F, 2], [0x180, 0x24F, 3], [0x370, 0x3FF, 7], [0x400, 0x4FF, 9], [0x1E00, 0x1EFF, 29], [0x2000, 0x206F, 31], [0x20A0, 0x20CF, 33],
    [0x2190, 0x21FF, 37], [0x2200, 0x22FF, 38], [0x2500, 0x257F, 41], [0x25A0, 0x25FF, 45], [0x2600, 0x26FF, 46], [0x3000, 0x303F, 48], [0x3040, 0x309F, 49], [0x30A0, 0x30FF, 50],
    [0x3200, 0x32FF, 54], [0x3300, 0x33FF, 55], [0x4E00, 0x9FFF, 59], [0xE000, 0xF8FF, 60], [0xF900, 0xFAFF, 61], [0xFF00, 0xFFEF, 68]];
  function buildOS2(o) {
    var ur = [0, 0, 0, 0], cp = [0, 0], minC = 0xFFFF, maxC = 0, hasJa = false, hasLat = false;
    o.cps.forEach(function (c) {
      if (c <= 0xFFFF) { if (c < minC) minC = c; if (c > maxC) maxC = c; } else { maxC = 0xFFFF; }
      for (var i = 0; i < UNI_RANGES.length; i++) { var r = UNI_RANGES[i]; if (c >= r[0] && c <= r[1]) { ur[r[2] >> 5] |= (1 << (r[2] & 31)); break; } }
      if (c >= 0x3040 && c <= 0x30FF) hasJa = true; if (c >= 0x20 && c <= 0x7E) hasLat = true;
    });
    if (c32(o.cps, 0x10000)) ur[1] |= (1 << (57 - 32));
    if (hasLat) cp[0] |= 1; if (hasJa) cp[0] |= (1 << 17);
    if (minC > maxC) minC = maxC = 0;
    var em = o.upm, fsSel = (o.italic ? 1 : 0) | (o.bold ? 32 : 0) | ((!o.bold && !o.italic) ? 64 : 0) | (o.useTypo ? 128 : 0);
    var w = new Writer(96);
    w.u16(4).i16(o.avgWidth).u16(o.weight).u16(5).u16(o.fsType);
    w.i16(Math.round(em * 0.65)).i16(Math.round(em * 0.7)).i16(0).i16(Math.round(em * 0.14));
    w.i16(Math.round(em * 0.65)).i16(Math.round(em * 0.7)).i16(0).i16(Math.round(em * 0.48));
    w.i16(Math.round(em * 0.05)).i16(Math.round(em * 0.26)).i16(0);
    for (var i = 0; i < 10; i++) w.u8(0);
    ur.forEach(function (v) { w.u32(v >>> 0); });
    w.tag('NONE').u16(fsSel).u16(minC).u16(maxC);
    w.i16(o.m.typoAscent).i16(o.m.typoDescent).i16(o.m.typoLineGap).u16(o.m.winAscent).u16(o.m.winDescent);
    w.u32(cp[0] >>> 0).u32(cp[1] >>> 0).i16(o.xHeight).i16(o.capHeight).u16(0).u16(32).u16(o.maxContext || 1);
    return w.out();
  }
  function c32(cps, lim) { for (var i = 0; i < cps.length; i++) if (cps[i] >= lim) return true; return false; }

  /* ================= GPOS / GSUB / kern ================= */
  function coverage(gids) { var w = new Writer(4 + gids.length * 2); w.u16(1).u16(gids.length); gids.forEach(function (g) { w.u16(g); }); return w.out(); }
  function layoutTable(lookups, features) {
    /* lookups: [{type, subs:[Uint8Array]}]  features: [{tag, lookups:[idx]}] (tag昇順) */
    var scripts = ['DFLT', 'hani', 'kana', 'latn'], fi = features.map(function (f, i) { return i; });
    var lang = new Writer(8 + fi.length * 2); lang.u16(0).u16(0xFFFF).u16(fi.length); fi.forEach(function (i) { lang.u16(i); }); lang = lang.out();
    var sc = new Writer(64); sc.u16(scripts.length);
    var scOff = 2 + scripts.length * 6; scripts.forEach(function (t, i) { sc.tag(t).off16(scOff + i * (4 + lang.length)); });
    scripts.forEach(function () { sc.off16(4).u16(0).bytes(lang); });
    var scriptList = sc.out();
    var fw = new Writer(64); fw.u16(features.length);
    var fOff = 2 + features.length * 6, fbodies = [];
    features.forEach(function (f) { var b = new Writer(8); b.u16(0).u16(f.lookups.length); f.lookups.forEach(function (l) { b.u16(l); }); fbodies.push(b.out()); });
    var acc = fOff; features.forEach(function (f, i) { fw.tag(f.tag).off16(acc); acc += fbodies[i].length; });
    fbodies.forEach(function (b) { fw.bytes(b); });
    var featureList = fw.out();
    var lbodies = lookups.map(function (L) {
      var b = new Writer(64), hd = 6 + L.subs.length * 2; b.u16(L.type).u16(0).u16(L.subs.length);
      var o = hd; L.subs.forEach(function (s) { b.off16(o); o += s.length; }); L.subs.forEach(function (s) { b.bytes(s); }); return b.out();
    });
    var lw = new Writer(64); lw.u16(lookups.length); var lo = 2 + lookups.length * 2;
    lbodies.forEach(function (b) { lw.off16(lo); lo += b.length; }); lbodies.forEach(function (b) { lw.bytes(b); });
    var lookupList = lw.out();
    var w = new Writer(10 + scriptList.length + featureList.length + lookupList.length);
    var o1 = 10, o2 = o1 + scriptList.length, o3 = o2 + featureList.length;
    w.u16(1).u16(0).off16(o1).off16(o2).off16(o3).bytes(scriptList).bytes(featureList).bytes(lookupList);
    return w.out();
  }
  function pairSubtables(pairs) { /* pairs: [[g1,g2,v]] */
    var by = new Map(); pairs.forEach(function (p) { if (!by.has(p[0])) by.set(p[0], []); by.get(p[0]).push([p[1], p[2]]); });
    var firsts = Array.from(by.keys()).sort(function (a, b) { return a - b; }), subs = [], cur = [], size = 0;
    function flush() {
      if (!cur.length) return;
      var hd = 10 + cur.length * 2, cov = coverage(cur), bodies = cur.map(function (g) {
        var l = by.get(g).sort(function (a, b) { return a[0] - b[0]; }), w = new Writer(2 + l.length * 4); w.u16(l.length);
        l.forEach(function (e) { w.u16(e[0]).i16(e[1]); }); return w.out();
      });
      var w = new Writer(hd + cov.length + 64); w.u16(1).off16(hd + bodies.reduce(function (s, b) { return s + b.length; }, 0)).u16(4).u16(0).u16(cur.length);
      var o = hd; bodies.forEach(function (b) { w.off16(o); o += b.length; }); bodies.forEach(function (b) { w.bytes(b); }); w.bytes(cov);
      subs.push(w.out()); cur = []; size = 0;
    }
    firsts.forEach(function (g) { var s = 2 + by.get(g).length * 4 + 2 + 2; if (size + s > 52000) flush(); cur.push(g); size += s; });
    flush(); return subs;
  }
  function buildKernTable(pairs) {
    var l = pairs.slice().sort(function (a, b) { return (a[0] - b[0]) || (a[1] - b[1]); }), n = l.length;
    var w = new Writer(24 + n * 6); w.u16(0).u16(1).u16(0).u16(14 + n * 6).u16(1).u16(n);
    var p2 = Math.pow(2, lg2(n)); w.u16(p2 * 6).u16(lg2(n)).u16(n * 6 - p2 * 6);
    l.forEach(function (e) { w.u16(e[0]).u16(e[1]).i16(e[2]); }); return w.out();
  }

  /* ================= sfnt 組み立て ================= */
  function assembleSfnt(flavor, tables0) { /* tables: {tag: Uint8Array}（headのcheckSumAdjustmentは自動で計算し直す） */
    var tables = {}; Object.keys(tables0).forEach(function (k) { tables[k] = tables0[k]; });
    if (tables.head) { tables.head = tables.head.slice(); tables.head[8] = tables.head[9] = tables.head[10] = tables.head[11] = 0; }
    var tags = Object.keys(tables).sort(), n = tags.length, w = new Writer(1 << 16);
    var lg = lg2(n), sr = Math.pow(2, lg) * 16;
    w.u32(flavor === 'OTTO' ? 0x4F54544F : 0x00010000).u16(n).u16(sr).u16(lg).u16(n * 16 - sr);
    var off = 12 + n * 16, recs = [];
    tags.forEach(function (t) { var d = tables[t]; recs.push([t, checksum(d), off, d.length]); off += (d.length + 3) & ~3; });
    recs.forEach(function (r) { w.tag(r[0]).u32(r[1]).u32(r[2]).u32(r[3]); });
    tags.forEach(function (t) { w.bytes(tables[t]).pad(4); });
    var out = w.out(), headRec = recs.filter(function (r) { return r[0] === 'head'; })[0];
    if (headRec) {
      var adj = (0xB1B0AFBA - checksum(out)) >>> 0, o = headRec[2] + 8;
      out[o] = adj >>> 24; out[o + 1] = (adj >>> 16) & 255; out[o + 2] = (adj >>> 8) & 255; out[o + 3] = adj & 255;
      if (tables0.head) { tables0.head[8] = out[o]; tables0.head[9] = out[o + 1]; tables0.head[10] = out[o + 2]; tables0.head[11] = out[o + 3]; }
    }
    return out;
  }

  /* ================= プロジェクト → フォント ================= */
  var WS = { 0x20: 1, 0xA0: 1, 0x3000: 1, 0x2000: 1, 0x2001: 1, 0x2002: 1, 0x2003: 1, 0x2009: 1, 0x200A: 1, 0x202F: 1 };
  function sanitizePS(s) { var t = String(s).replace(/[^A-Za-z0-9\-]/g, ''); return (t || 'FontStudio').slice(0, 40); }
  var STYLE = { Regular: [400, 0, 0], Bold: [700, 1, 0], Italic: [400, 0, 1], 'Bold Italic': [700, 1, 1] };

  function notdefOutline(m) {
    var em = m.ascender - m.descender, side = Math.round(em * 0.06), t = Math.max(2, Math.round(em * 0.04));
    var w = Math.round(m.upm * 0.5), top = Math.round(m.ascender * 0.9), bot = 0;
    function box(x0, y0, x1, y1, cw) { var pts = cw ? [[x0, y0], [x0, y1], [x1, y1], [x1, y0]] : [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; return { closed: true, nodes: pts.map(function (p) { return { x: p[0], y: p[1] }; }) }; }
    return { adv: w, outline: [box(side, bot, w - side, top, true), box(side + t, bot + t, w - side - t, top - t, false)] };
  }

  /* opts: {format:'ttf'|'otf', style, weight, fsType, emptyGlyphs:'skip'|'keep', kerning, liga, subs, legacyKern, tol} */
  function prepare(P, opts) {
    var warns = [], m = P.metrics, upm = m.upm;
    var cps = Object.keys(P.glyphs).map(Number).filter(function (c) { return isFinite(c) && c >= 0 && c <= 0x10FFFF && !(c >= 0xD800 && c <= 0xDFFF); }).sort(function (a, b) { return a - b; });
    var G = [], notdef = notdefOutline(m);
    G.push({ cp: null, name: '.notdef', adv: notdef.adv, outline: notdef.outline });
    var skipped = 0, empty = 0, cust = { pua: 0, un: 0, named: 0 }, CU = FS.Custom;
    cps.forEach(function (cp) {
      var g = P.glyphs[cp], has = g.outline && g.outline.length;
      if (!has && opts.emptyGlyphs !== 'keep' && !WS[cp]) { skipped++; return; }
      if (!has) empty++;
      var adv = Math.max(0, Math.round(Number(g.advance) || 0));
      if (adv > 65535) { warns.push('U+' + cp.toString(16).toUpperCase() + ' の文字幅が大きすぎるため65535にしました'); adv = 65535; }
      /* 独自グリフ: 未割り当てのものは cmap に入れない（cp:null）が、グリフとしては収録する。key は P.glyphs のキー */
      var un = !!(CU && CU.isUn(P, cp)), isC = !!(CU && CU.isCustom(P, cp)), cn = isC ? CU.psName(P, cp) : '';
      if (isC) { if (un) cust.un++; else cust.pua++; if (cn) cust.named++; }
      var gname = cn || (un ? 'cust' + ('000000' + cp.toString(16).toUpperCase()).slice(-6) : (cp > 0xFFFF ? 'u' + cp.toString(16).toUpperCase() : 'uni' + ('0000' + cp.toString(16).toUpperCase()).slice(-4)));
      G.push({ cp: un ? null : cp, key: cp, name: gname, cname: cn, adv: adv, outline: has ? g.outline : [] });
    });
    /* グリフ名は重複させない（独自の名前が他と同じになったときは .1 .2 … を付ける） */
    (function () { var seen = new Set(); G.forEach(function (g) { var n = g.name, k = 1; while (seen.has(n)) n = g.name + '.' + (k++); g.name = n; seen.add(n); }); })();
    var colorGlyphs = [];
    if (opts.color !== false && FS.colorLayers) {
      var baseN = G.length;
      for (var bi = 1; bi < baseN; bi++) {
        var bg = G[bi], cl = FS.colorLayers(P.glyphs[bg.key !== undefined ? bg.key : bg.cp]);
        if (!cl) continue;
        var rec = { base: bi, layers: [] };
        cl.forEach(function (Lc, li) {
          var lg = { cp: null, name: bg.name + '.l' + (li + 1), adv: bg.adv, outline: Lc.outline, layer: true };
          G.push(lg); rec.layers.push({ glyph: G.length - 1, color: Lc.color, alpha: Lc.alpha, outline: Lc.outline });
        });
        colorGlyphs.push(rec);
      }
    }
    if (G.length > 65535) throw new Error('グリフ数が多すぎます（上限65535、現在 ' + G.length + '）');
    if (G.length === 1) throw new Error('書き出せるグリフがありません（描画データのあるグリフがありません）');
    var gidOf = new Map(); G.forEach(function (g, i) { g.gid = i; if (g.cp !== null) gidOf.set(g.cp, i); else if (g.key !== undefined) gidOf.set(g.key, i); });
    return { P: P, G: G, gidOf: gidOf, warns: warns, skipped: skipped, emptyKept: empty, colorGlyphs: colorGlyphs, custom: cust };
  }

  function nameRecords(P, opts, ps) {
    var style = opts.style, fam = P.name, full = style === 'Regular' ? fam : fam + ' ' + style;
    var ver = 'Version ' + (P.version || '1.000');
    var recs = [{ id: 0, text: P.copyright || '' }, { id: 1, text: fam }, { id: 2, text: style }, { id: 3, text: (P.version || '1.000') + ';' + ps }, { id: 4, text: full }, { id: 5, text: ver }, { id: 6, text: ps }];
    if (P.author) recs.push({ id: 9, text: P.author });
    if (P.license) { recs.push({ id: 13, text: P.license }); var mu = /https?:\/\/\S+/.exec(P.license); if (mu) recs.push({ id: 14, text: mu[0] }); }
    return { recs: recs, fam: fam, full: full, ver: ver };
  }

  function buildSfnt(P, opts, prep) {
    prep = prep || prepare(P, opts);
    var G = prep.G, gidOf = prep.gidOf, m = P.metrics, upm = m.upm, n = G.length, isCFF = opts.format === 'otf';
    var st = STYLE[opts.style] || STYLE.Regular, weight = opts.weight || st[0], tol = opts.tol || 0.5;
    var tables = {}, bb = [1e9, 1e9, -1e9, -1e9], maxPts = 0, maxCont = 0, advMax = 0, minLsb = 1e9, minRsb = 1e9, xMaxExt = -1e9;
    var locaFmt = 0;
    if (!isCFF) {
      var chunks = [], loca = [0], off = 0;
      G.forEach(function (g) {
        var cs = ttContours(g.outline, tol), e = encodeGlyf(cs);
        g.bb = e.bb; chunks.push(e.data); off += e.data.length; loca.push(off); if (e.pts > maxPts) maxPts = e.pts; if (cs.length > maxCont) maxCont = cs.length;
      });
      var lw = new Writer(off + 16); chunks.forEach(function (c) { lw.bytes(c); });
      tables.glyf = lw.out();
      var shortLoca = off / 2 <= 65535, lo = new Writer(loca.length * 4);
      loca.forEach(function (v) { if (shortLoca) lo.u16(v / 2); else lo.u32(v); });
      tables.loca = lo.out(); locaFmt = shortLoca ? 0 : 1;
    }
    G.forEach(function (g) {
      if (g.adv > advMax) advMax = g.adv;
      if (g.bb) {
        if (g.bb[0] < bb[0]) bb[0] = g.bb[0]; if (g.bb[1] < bb[1]) bb[1] = g.bb[1]; if (g.bb[2] > bb[2]) bb[2] = g.bb[2]; if (g.bb[3] > bb[3]) bb[3] = g.bb[3];
      }
    });
    if (isCFF) { /* bbはcharString生成後に確定 */
      var mode = {}, best = 0, bestN = -1; G.forEach(function (g) { mode[g.adv] = (mode[g.adv] || 0) + 1; if (mode[g.adv] > bestN) { bestN = mode[g.adv]; best = g.adv; } });
      var ps0 = sanitizePS(P.name) + '-' + opts.style.replace(/\s/g, '');
      var nr0 = nameRecords(P, opts, ps0);
      var tmpBB = [0, 0, 0, 0];
      /* 先にcharstringを作ってbboxを得る */
      var csTmp = G.map(function (g) { return charString(g.outline, g.adv, best, best); });
      bb = [1e9, 1e9, -1e9, -1e9];
      csTmp.forEach(function (c, i) { G[i].bb = c.bb; if (c.bb) { if (c.bb[0] < bb[0]) bb[0] = c.bb[0]; if (c.bb[1] < bb[1]) bb[1] = c.bb[1]; if (c.bb[2] > bb[2]) bb[2] = c.bb[2]; if (c.bb[3] > bb[3]) bb[3] = c.bb[3]; } });
      if (bb[0] > bb[2]) bb = [0, 0, 0, 0];
      tables['CFF '] = buildCFF(G, { defaultWidth: best, version: P.version || '1.000', fullName: nr0.full, familyName: nr0.fam, psName: ps0, bbox: bb, upm: upm });
    }
    if (bb[0] > bb[2]) bb = [0, 0, 0, 0];
    var hm = new Writer(n * 4);
    G.forEach(function (g) {
      var lsb = g.bb ? g.bb[0] : 0; hm.u16(g.adv).i16(lsb);
      if (g.bb) { var rsb = g.adv - g.bb[2]; if (g.bb[0] < minLsb) minLsb = g.bb[0]; if (rsb < minRsb) minRsb = rsb; if (g.bb[2] > xMaxExt) xMaxExt = g.bb[2]; }
    });
    if (minLsb === 1e9) { minLsb = 0; minRsb = 0; xMaxExt = 0; }
    tables.hmtx = hm.out();
    var ext = FS.store && FS.store.extMetrics ? FS.store.extMetrics(P, { ymax: bb[3], ymin: bb[1] }) : { hheaAscent: m.ascender, hheaDescent: m.descender, hheaLineGap: m.lineGap, typoAscent: m.ascender, typoDescent: m.descender, typoLineGap: m.lineGap, winAscent: Math.max(m.ascender, bb[3]), winDescent: Math.max(-m.descender, -bb[1]) };
    var dt = longDate(P.created || Date.now()), mt = longDate(Date.now());
    var ver = parseFloat(P.version); if (!isFinite(ver)) ver = 1;
    var hd = new Writer(54);
    hd.u32(0x00010000).i32(fixed(ver)).u32(0).u32(0x5F0F3CF5).u16(3).u16(upm).u32(dt[0]).u32(dt[1]).u32(mt[0]).u32(mt[1]);
    hd.i16(bb[0]).i16(bb[1]).i16(bb[2]).i16(bb[3]).u16((st[1] ? 1 : 0) | (st[2] ? 2 : 0)).u16(8).i16(2).i16(isCFF ? 0 : locaFmt).i16(0);
    tables.head = hd.out();
    var hh = new Writer(36);
    hh.u32(0x00010000).i16(ext.hheaAscent).i16(ext.hheaDescent).i16(ext.hheaLineGap).u16(advMax).i16(minLsb).i16(minRsb).i16(xMaxExt).i16(1).i16(0).i16(0);
    for (var i = 0; i < 4; i++) hh.i16(0);
    hh.i16(0).u16(n); tables.hhea = hh.out();
    var mp = new Writer(32);
    if (isCFF) mp.u32(0x00005000).u16(n);
    else mp.u32(0x00010000).u16(n).u16(maxPts).u16(maxCont).u16(0).u16(0).u16(2).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0);
    tables.maxp = mp.out();
    var map = []; G.forEach(function (g) { if (g.cp !== null) map.push([g.cp, g.gid]); });
    tables.cmap = buildCmap(map);
    var ps = sanitizePS(P.name) + '-' + opts.style.replace(/\s/g, '');
    var nr = nameRecords(P, opts, ps);
    tables.name = buildName(nr.recs);
    var sumAdv = 0, cntAdv = 0; G.forEach(function (g) { if (g.cp !== null) { sumAdv += g.adv; cntAdv++; } });
    tables['OS/2'] = buildOS2({ upm: upm, avgWidth: cntAdv ? Math.round(sumAdv / cntAdv) : 0, weight: weight, fsType: opts.fsType | 0, cps: map.map(function (e) { return e[0]; }), italic: st[2], bold: st[1], useTypo: !!(P.metricsExt && P.metricsExt.useTypo), m: ext, xHeight: m.xHeight, capHeight: m.capHeight, maxContext: 1 });
    var allSame = G.every(function (g) { return g.adv === G[1].adv; });
    var po = new Writer(32); po.u32(0x00030000).i32(0).i16(-Math.round(upm * 0.1)).i16(Math.round(upm * 0.05)).u32(allSame ? 1 : 0).u32(0).u32(0).u32(0).u32(0);
    tables.post = po.out();
    /* 独自グリフに名前があるTTFは post を形式2にして、グリフ名を収録する（OTF/CFFは名前をCFF側に持つため対象外） */
    if (!isCFF && G.some(function (g) { return g.cname; })) {
      var pw = new Writer(32 + 2 + n * 4 + 64); pw.u32(0x00020000).i32(0).i16(-Math.round(upm * 0.1)).i16(Math.round(upm * 0.05)).u32(allSame ? 1 : 0).u32(0).u32(0).u32(0).u32(0);
      pw.u16(n); var strs = [], nxt = 258;
      G.forEach(function (g, i) { if (i === 0) { pw.u16(0); return; } pw.u16(nxt++); strs.push(g.name.slice(0, 63)); });
      strs.forEach(function (t) { pw.u8(t.length); for (var q = 0; q < t.length; q++) pw.u8(t.charCodeAt(q) & 127); });
      tables.post = pw.out();
    }

    /* カーニング・合字・置換 */
    var notes = [], pairs = [];

    if (opts.kerning !== false) {
      var miss = 0;
      (P.kerning || []).forEach(function (k) { var a = gidOf.get(k.left), b = gidOf.get(k.right); if (a === undefined || b === undefined) { miss++; return; } if (k.value) pairs.push([a, b, Math.max(-32768, Math.min(32767, k.value))]); });
      if (miss) notes.push('カーニングのうち ' + miss + ' 組は、書き出されないグリフを含むため除きました');
    }
    var lookups = [], gposLook = [], gsubLook = [], gsubFeat = [];
    if (pairs.length) {
      var subs = pairSubtables(pairs);
      tables.GPOS = layoutTable([{ type: 2, subs: subs }], [{ tag: 'kern', lookups: [0] }]);
      if (opts.legacyKern !== false && pairs.length <= 10920) tables.kern = buildKernTable(pairs);
      else if (opts.legacyKern !== false) notes.push('カーニングが多いため、旧形式のkernテーブルは省略しました（GPOSには入っています）');
    }
    var featMap = new Map(), lk = [];
    if (opts.liga !== false) {
      var ligs = {}, nl = 0, ml = 0;
      (P.ligatures || []).forEach(function (l) {
        var seq = l.seq.map(function (c) { return gidOf.get(c); }), to = gidOf.get(l.glyph);
        if (to === undefined || seq.some(function (x) { return x === undefined; })) { ml++; return; }
        (ligs[seq[0]] = ligs[seq[0]] || []).push({ comps: seq.slice(1), glyph: to }); nl++;
      });
      if (ml) notes.push('合字のうち ' + ml + ' 件は、書き出されないグリフを含むため除きました');
      if (nl) {
        var firsts = Object.keys(ligs).map(Number).sort(function (a, b) { return a - b; });
        var sets = firsts.map(function (f) {
          var L = ligs[f].sort(function (a, b) { return b.comps.length - a.comps.length; }), bodies = L.map(function (e) { var w = new Writer(8); w.u16(e.glyph).u16(e.comps.length + 1); e.comps.forEach(function (c) { w.u16(c); }); return w.out(); });
          var w = new Writer(32); w.u16(L.length); var o = 2 + L.length * 2; bodies.forEach(function (b) { w.off16(o); o += b.length; }); bodies.forEach(function (b) { w.bytes(b); }); return w.out();
        });
        var cov = coverage(firsts), hdl = 6 + sets.length * 2, sw = new Writer(hdl + cov.length + 64);
        sw.u16(1).off16(hdl + sets.reduce(function (s, b) { return s + b.length; }, 0)).u16(sets.length);
        var so = hdl; sets.forEach(function (b) { sw.off16(so); so += b.length; }); sets.forEach(function (b) { sw.bytes(b); }); sw.bytes(cov);
        lk.push({ type: 4, subs: [sw.out()] }); featMap.set('liga', [lk.length - 1]);
      }
    }
    if (opts.subs !== false) {
      var byF = {}, ms = 0;
      (P.substitutions || []).forEach(function (r) {
        var a = gidOf.get(r.from), b = gidOf.get(r.to); if (a === undefined || b === undefined) { ms++; return; }
        (byF[r.feature] = byF[r.feature] || []).push([a, b]);
      });
      if (ms) notes.push('グリフ置換のうち ' + ms + ' 件は、書き出されないグリフを含むため除きました');
      Object.keys(byF).forEach(function (tag) {
        var l = byF[tag].sort(function (x, y) { return x[0] - y[0]; }), cov2 = coverage(l.map(function (e) { return e[0]; }));
        var w = new Writer(8 + l.length * 2 + cov2.length); w.u16(2).off16(6 + l.length * 2).u16(l.length); l.forEach(function (e) { w.u16(e[1]); }); w.bytes(cov2);
        lk.push({ type: 1, subs: [w.out()] });
        var cur = featMap.get(tag) || []; cur.push(lk.length - 1); featMap.set(tag, cur);
      });
    }
    if (lk.length) {
      var feats = Array.from(featMap.keys()).sort().map(function (t) { return { tag: t, lookups: featMap.get(t) }; });
      tables.GSUB = layoutTable(lk, feats);
    }
    if (prep.colorGlyphs && prep.colorGlyphs.length) {
      var pal = new Map(), palList = [];
      function palIdx(hex, alpha) {
        var k = hex + ':' + Math.round(alpha * 255);
        if (!pal.has(k)) { pal.set(k, palList.length); palList.push([parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16), Math.round(alpha * 255)]); }
        return pal.get(k);
      }
      var nl = 0; prep.colorGlyphs.forEach(function (c) { nl += c.layers.length; });
      var cw = new Writer(14 + prep.colorGlyphs.length * 6 + nl * 4), lw2 = new Writer(nl * 4), idx = 0;
      cw.u16(0).u16(prep.colorGlyphs.length).u32(14).u32(14 + prep.colorGlyphs.length * 6).u16(nl);
      prep.colorGlyphs.forEach(function (c) {
        cw.u16(c.base).u16(idx).u16(c.layers.length); idx += c.layers.length;
        c.layers.forEach(function (l) { lw2.u16(l.glyph).u16(l.color ? palIdx(l.color, l.alpha) : 0xFFFF); });
      });
      cw.bytes(lw2.out()); tables.COLR = cw.out();
      if (palList.length > 65534) throw new Error('パレットの色が多すぎます');
      var cp2 = new Writer(14 + palList.length * 4);
      cp2.u16(0).u16(palList.length).u16(1).u16(palList.length).u32(14).u16(0);
      palList.forEach(function (c) { cp2.u8(c[2]).u8(c[1]).u8(c[0]).u8(c[3]); });
      tables.CPAL = cp2.out();
      if (opts.colorSvg !== false) {
        var enc = new TextEncoder(), docs = prep.colorGlyphs.map(function (c) {
          var f2 = function (v) { return Math.round(v * 100) / 100; }, body = c.layers.map(function (l) {
            var d = '';
            l.outline.forEach(function (ct) {
              var Nn = ct.nodes, n2 = Nn.length; if (n2 < 2) return;
              d += 'M' + f2(Nn[0].x) + ' ' + f2(-Nn[0].y);
              for (var i2 = 0; i2 < n2; i2++) {
                var a2 = Nn[i2], b2 = Nn[(i2 + 1) % n2];
                if (a2.ox != null || b2.ix != null) d += 'C' + f2(a2.ox != null ? a2.ox : a2.x) + ' ' + f2(-(a2.oy != null ? a2.oy : a2.y)) + ' ' + f2(b2.ix != null ? b2.ix : b2.x) + ' ' + f2(-(b2.iy != null ? b2.iy : b2.y)) + ' ' + f2(b2.x) + ' ' + f2(-b2.y);
                else if (i2 < n2 - 1) d += 'L' + f2(b2.x) + ' ' + f2(-b2.y);
              }
              d += 'Z';
            });
            return '<path' + (l.color ? ' fill="' + l.color + '"' : '') + (l.alpha < 1 ? ' fill-opacity="' + f2(l.alpha) + '"' : '') + ' d="' + d + '"/>';
          }).join('');
          return { gid: c.base, data: enc.encode('<svg xmlns="http://www.w3.org/2000/svg"><g id="glyph' + c.base + '">' + body + '</g></svg>') };
        });
        var sv = new Writer(32 + docs.length * 12), off = 2 + docs.length * 12;
        sv.u16(0).u32(10).u32(0).u16(docs.length);
        docs.forEach(function (d) { sv.u16(d.gid).u16(d.gid).u32(off).u32(d.data.length); off += d.data.length; });
        docs.forEach(function (d) { sv.bytes(d.data); });
        tables['SVG '] = sv.out();
      }
      notes.push('カラーグリフ ' + prep.colorGlyphs.length + '個を、COLR/CPAL' + (opts.colorSvg !== false ? '・SVG' : '') + 'テーブルで書き出しました（色に対応しないソフトでは単色の形で表示されます）');
    }
    var sf = assembleSfnt(isCFF ? 'OTTO' : 'TTF', tables);
    return { bytes: sf, tables: tables, glyphs: G, customInfo: { pua: prep.custom ? prep.custom.pua : 0, un: prep.custom ? prep.custom.un : 0, named: !isCFF && prep.custom ? prep.custom.named : 0 }, notes: notes.concat(prep.warns), pairs: pairs.length, flavor: isCFF ? 'OTTO' : 'TTF', colors: (prep.colorGlyphs || []).length, colorCps: (prep.colorGlyphs || []).map(function (c) { return G[c.base].cp; }), skipped: prep.skipped, ps: ps, family: nr.fam, full: nr.full };
  }

  /* ================= ZIP（無圧縮）書き出し ================= */
  var crcT = null;
  function crc32(a) {
    if (!crcT) { crcT = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0; } }
    var c2 = 0xFFFFFFFF; for (var i = 0; i < a.length; i++) c2 = crcT[(c2 ^ a[i]) & 255] ^ (c2 >>> 8); return (c2 ^ 0xFFFFFFFF) >>> 0;
  }
  function zipStore(files) { /* [{name, data:Uint8Array}] */
    var w = new Writer(1 << 16), cd = [], enc = new TextEncoder(), d = new Date();
    var dt = ((d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate()) & 0xFFFF, tm = (d.getHours() << 11 | d.getMinutes() << 5 | (d.getSeconds() >> 1)) & 0xFFFF;
    function le16(v) { w.u8(v & 255).u8(v >> 8 & 255); } function le32(v) { le16(v & 0xFFFF); le16(v >>> 16); }
    files.forEach(function (f) {
      var nm = enc.encode(f.name), crc = crc32(f.data), off = w.n;
      le32(0x04034B50); le16(20); le16(0x0800); le16(0); le16(tm); le16(dt); le32(crc); le32(f.data.length); le32(f.data.length); le16(nm.length); le16(0); w.bytes(nm).bytes(f.data);
      cd.push({ nm: nm, crc: crc, len: f.data.length, off: off });
    });
    var start = w.n;
    cd.forEach(function (e) { le32(0x02014B50); le16(20); le16(20); le16(0x0800); le16(0); le16(tm); le16(dt); le32(e.crc); le32(e.len); le32(e.len); le16(e.nm.length); le16(0); le16(0); le16(0); le16(0); le32(0); le32(e.off); w.bytes(e.nm); });
    var size = w.n - start; le32(0x06054B50); le16(0); le16(0); le16(cd.length); le16(cd.length); le32(size); le32(start); le16(0);
    return w.out();
  }

  /* ================= WOFF (zlib) ================= */
  function zlibCompress(data) {
    if (typeof CompressionStream === 'undefined') return Promise.resolve(null);
    var cs = new CompressionStream('deflate'), wr = cs.writable.getWriter();
    wr.write(data); wr.close();
    return new Response(cs.readable).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  function tcs(t, d) { if (t === 'head') { var h = d.slice(); h[8] = h[9] = h[10] = h[11] = 0; return checksum(h); } return checksum(d); }
  function buildWOFF(sfntTables, flavor, meta, compress) {
    var tags = Object.keys(sfntTables).sort(), comp = compress || zlibCompress;
    return Promise.all(tags.map(function (t) {
      var d = sfntTables[t]; return Promise.resolve(comp(d)).then(function (c) { return { t: t, d: d, c: c && c.length < d.length ? c : d }; });
    })).then(function (list) {
      var n = list.length, off = 44 + n * 20, total = 12 + n * 16, w = new Writer(1 << 16);
      list.forEach(function (e) { total += (e.d.length + 3) & ~3; });
      var dirW = new Writer(n * 20), offs = [], o = off;
      list.forEach(function (e) { offs.push(o); o += (e.c.length + 3) & ~3; });
      var sum = 0; var len = o;
      w.tag('wOFF').u32(flavor === 'OTTO' ? 0x4F54544F : 0x00010000).u32(len).u16(n).u16(0).u32(total).u16(meta.major).u16(meta.minor).u32(0).u32(0).u32(0).u32(0).u32(0);
      list.forEach(function (e, i) { w.tag(e.t).u32(offs[i]).u32(e.c.length).u32(e.d.length).u32(tcs(e.t, e.d)); });
      list.forEach(function (e) { w.bytes(e.c).pad(4); });
      return { bytes: w.out(), compressed: list.filter(function (e) { return e.c !== e.d; }).length, tables: n };
    });
  }

  /* ================= Brotli エンコーダ（RFC 7932 準拠・LZ77＋ハフマン） ================= */
  function BitW() { this.b = new Uint8Array(1 << 16); this.p = 0; this.acc = 0; this.na = 0; }
  BitW.prototype.put = function (v, n) {
    if (!n) return;
    this.acc |= v << this.na; this.na += n;
    while (this.na >= 8) { if (this.p >= this.b.length) { var nb = new Uint8Array(this.b.length * 2); nb.set(this.b); this.b = nb; } this.b[this.p++] = this.acc & 255; this.acc >>>= 8; this.na -= 8; }
  };
  BitW.prototype.finish = function () { if (this.na > 0) this.put(0, 8 - this.na); return this.b.slice(0, this.p); };

  function huffLens(freq, maxLen) {
    var n = freq.length, lens = new Uint8Array(n), syms = [];
    for (var i = 0; i < n; i++) if (freq[i] > 0) syms.push(i);
    if (syms.length === 0) return lens;
    if (syms.length === 1) { lens[syms[0]] = 1; return lens; }
    var cnt = syms.map(function (s) { return freq[s]; });
    for (;;) {
      var order = syms.map(function (s, k) { return k; }).sort(function (a, b) { return cnt[a] - cnt[b] || a - b; });
      var nodes = [], q1 = [], q2 = [], parent = [];
      order.forEach(function (k) { nodes.push({ w: cnt[k], leaf: k }); });
      var all = nodes.slice(), h1 = 0, h2 = 0, tree = [];
      function take() {
        if (h1 < all.length && (h2 >= q2.length || all[h1].w <= q2[h2].w)) return all[h1++];
        return q2[h2++];
      }
      var total = all.length;
      for (var c = 0; c < total - 1; c++) { var a = take(), b = take(); q2.push({ w: a.w + b.w, l: a, r: b }); }
      var root = q2[q2.length - 1], depth = new Array(syms.length), mx = 0;
      (function walk(nd, d) { if (nd.leaf !== undefined) { depth[nd.leaf] = d; if (d > mx) mx = d; return; } walk(nd.l, d + 1); walk(nd.r, d + 1); })(root, 0);
      if (mx <= maxLen) { syms.forEach(function (s, k) { lens[s] = depth[k]; }); return lens; }
      cnt = cnt.map(function (v) { return Math.max(1, (v + 1) >> 1); });
    }
  }
  function canonCodes(lens) {
    var n = lens.length, maxL = 0, i; for (i = 0; i < n; i++) if (lens[i] > maxL) maxL = lens[i];
    var bl = new Array(maxL + 2).fill(0); for (i = 0; i < n; i++) if (lens[i]) bl[lens[i]]++;
    var next = new Array(maxL + 2).fill(0), code = 0;
    for (var b = 1; b <= maxL; b++) { code = (code + bl[b - 1]) << 1; next[b] = code; }
    var codes = new Uint32Array(n);
    for (i = 0; i < n; i++) if (lens[i]) { var c = next[lens[i]]++, r = 0; for (var k = 0; k < lens[i]; k++) { r = (r << 1) | (c & 1); c >>= 1; } codes[i] = r; }
    return codes;
  }
  var CL_ORDER = [1, 2, 3, 4, 0, 5, 17, 6, 16, 7, 8, 9, 10, 11, 12, 13, 14, 15];
  var CL_BITS = [[2, 0], [4, 7], [3, 3], [2, 2], [2, 1], [4, 15]];
  /* 1つのアルファベットの符号を書き出し、{lens,codes} を返す */
  function writePrefix(bw, freq, alpha) {
    var lens = huffLens(freq, 15), nz = [], i;
    for (i = 0; i < alpha; i++) if (lens[i]) nz.push(i);
    if (nz.length <= 1) {
      var sym = nz.length ? nz[0] : 0, ab = (alpha - 1).toString(2).length;
      bw.put(1, 2); bw.put(0, 2); bw.put(sym, ab);
      return { lens: new Uint8Array(alpha), codes: new Uint32Array(alpha), single: true };
    }
    var last = nz[nz.length - 1], seq = [];
    for (i = 0; i <= last;) {
      if (lens[i] === 0) {
        var r = 0; while (i + r <= last && lens[i + r] === 0) r++;
        if (r >= 3) {
          var rem = r;
          while (rem >= 3) { var k = Math.min(rem, 10); seq.push([17, k - 3]); rem -= k; i += k; if (rem >= 1 && rem >= 3) { seq.push([0, 0]); rem--; i++; } }
          while (rem > 0) { seq.push([0, 0]); rem--; i++; }
          continue;
        }
      }
      seq.push([lens[i], 0]); i++;
    }
    var cf = new Array(18).fill(0); seq.forEach(function (e) { cf[e[0]]++; });
    var cl = huffLens(cf, 5), clNz = 0; for (i = 0; i < 18; i++) if (cl[i]) clNz++;
    if (clNz === 1) { for (i = 0; i < 18; i++) if (cl[i]) cl[i] = 0; /* 単一記号は0ビット符号 */ }
    var ccodes = canonCodes(cl);
    bw.put(0, 2);
    var space = 32, nums = 0, single = clNz === 1, lenArr = cl.slice();
    if (single) { for (i = 0; i < 18; i++) if (cf[i]) lenArr[i] = 1; }
    for (i = 0; i < 18; i++) {
      var v = lenArr[CL_ORDER[i]]; bw.put(CL_BITS[v][1], CL_BITS[v][0]);
      if (v) { space -= 32 >> v; nums++; if (space <= 0) break; }
    }
    seq.forEach(function (e) {
      if (!single) bw.put(ccodes[e[0]], cl[e[0]]);
      if (e[0] === 17) bw.put(e[1], 3);
    });
    return { lens: lens, codes: canonCodes(lens), single: false };
  }
  var INS_X = [0, 0, 0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 7, 8, 9, 10, 12, 14, 24], CPY_X = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 7, 8, 9, 10, 24];
  var INS_B = [], CPY_B = [];
  (function () { var b = 0; INS_X.forEach(function (x) { INS_B.push(b); b += 1 << x; }); b = 2; CPY_X.forEach(function (x) { CPY_B.push(b); b += 1 << x; }); })();
  function codeFor(v, B) { var i = B.length - 1; while (B[i] > v) i--; return i; }
  var CELL = [[128, 192, 384], [256, 320, 512], [448, 576, 640]];

  function brotliCompress(data) {
    var n = data.length, wb = 16, maxDist;
    var bw = new BitW();
    if (n + 16 <= 65536) { bw.put(0, 1); wb = 16; }
    else { wb = Math.min(24, Math.max(18, 32 - Math.clz32(n + 15))); bw.put(1, 1); bw.put(wb - 17, 3); }
    maxDist = (1 << wb) - 16;
    var HB = 16, head = new Int32Array(1 << HB).fill(-1), prev = new Int32Array(n).fill(-1);
    function hash(i) { return ((data[i] | data[i + 1] << 8 | data[i + 2] << 16 | data[i + 3] << 24) * 2654435761 >>> (32 - HB)) & ((1 << HB) - 1); }
    function ins(i) { if (i + 3 < n) { var h = hash(i); prev[i] = head[h]; head[h] = i; } }
    function best(i, end) {
      if (i + 4 > end) return null;
      var h = hash(i), j = head[h], bl = 3, bd = 0, depth = 24;
      while (j >= 0 && depth-- > 0) {
        var d = i - j; if (d > maxDist) break;
        if (data[j + bl] === data[i + bl] || bl < 4) {
          var l = 0; while (i + l < end && data[j + l] === data[i + l]) l++;
          if (l > bl) { bl = l; bd = d; if (l >= 258 || i + l >= end) break; }
        }
        j = prev[j];
      }
      return bl >= 4 && (bd < 65536 || bl >= 6) ? [bl, bd] : null;
    }
    var BLOCK = 1 << 20, start = 0;
    while (start < n) {
      var end = Math.min(n, start + BLOCK), isLast = end === n;
      var cmds = [], lit0 = start, i = start;
      while (i < end) {
        var m = best(i, end);
        if (m && i + 1 < end) { var m2 = best(i + 1, end); if (m2 && m2[0] > m[0] + 1) m = null; }
        if (m) {
          cmds.push([i - lit0, m[0], m[1], lit0]);
          for (var k = 0; k < m[0]; k++) ins(i + k);
          i += m[0]; lit0 = i;
        } else { ins(i); i++; }
      }
      var trailing = end - lit0; if (trailing > 0) cmds.push([trailing, 0, 0, lit0]);
      var lf = new Array(256).fill(0), cf = new Array(704).fill(0), df = new Array(64).fill(0), meta = [];
      cmds.forEach(function (c) {
        var ic = codeFor(c[0], INS_B), cc = c[1] ? codeFor(c[1], CPY_B) : 0, cell = CELL[ic >> 3][cc >> 3], dc = 0, de = 0, db = 0;
        var sym = cell + ((ic & 7) << 3) + (cc & 7);
        if (c[1]) { var x = c[2] + 3, nb = lg2(x) - 1; var low = (x >> nb) & 1; dc = 16 + 2 * (nb - 1) + low; de = x - ((2 + low) << nb); db = nb; df[dc]++; }
        cf[sym]++; for (var q = c[3]; q < c[3] + c[0]; q++) lf[data[q]]++;
        meta.push([sym, ic, c[0] - INS_B[ic], cc, c[1] - CPY_B[cc], c[3], c[0], dc, de, db, c[1]]);
      });
      var mlen = end - start, v = mlen - 1, nib = v < 65536 ? 4 : v < (1 << 20) ? 5 : 6;
      bw.put(isLast ? 1 : 0, 1); if (isLast) bw.put(0, 1);
      bw.put(nib - 4, 2); for (var z = 0; z < nib; z++) bw.put((v >> (4 * z)) & 15, 4);
      if (!isLast) bw.put(0, 1);
      bw.put(0, 1); bw.put(0, 1); bw.put(0, 1); bw.put(0, 2); bw.put(0, 4); bw.put(0, 2); bw.put(0, 1); bw.put(0, 1);
      var LT = writePrefix(bw, lf, 256), CT = writePrefix(bw, cf, 704), DT = writePrefix(bw, df, 64);
      meta.forEach(function (c, idx) {
        bw.put(CT.codes[c[0]], CT.lens[c[0]]);
        if (INS_X[c[1]]) bw.put(c[2], INS_X[c[1]]);
        if (c[10]) { if (CPY_X[c[3]]) bw.put(c[4], CPY_X[c[3]]); }
        else if (CPY_X[c[3]]) bw.put(0, CPY_X[c[3]]);
        for (var q = c[5]; q < c[5] + c[6]; q++) bw.put(LT.codes[data[q]], LT.lens[data[q]]);
        if (c[10]) { bw.put(DT.codes[c[7]], DT.lens[c[7]]); if (c[9]) bw.put(c[8], c[9]); }
      });
      start = end;
    }
    return bw.finish();
  }

  /* ================= WOFF2 ================= */
  var W2TAGS = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'];
  function base128(w, v) { var a = []; do { a.unshift(v & 127); v = Math.floor(v / 128); } while (v > 0); for (var i = 0; i < a.length; i++) w.u8(a[i] | (i < a.length - 1 ? 0x80 : 0)); }
  function buildWOFF2(sfntTables, flavor, meta) {
    var tags = Object.keys(sfntTables).sort(), parts = [], dir = new Writer(256), sfntSize = 12 + tags.length * 16;
    tags.forEach(function (t) {
      var d = sfntTables[t], idx = W2TAGS.indexOf(t); sfntSize += (d.length + 3) & ~3;
      var xf = (t === 'glyf' || t === 'loca') ? 3 : 0;
      dir.u8((idx >= 0 ? idx : 63) | (xf << 6)); if (idx < 0) dir.tag(t);
      base128(dir, d.length); parts.push(d);
    });
    var tot = 0; parts.forEach(function (p) { tot += p.length; });
    var all = new Uint8Array(tot), o = 0; parts.forEach(function (p) { all.set(p, o); o += p.length; });
    var comp = brotliCompress(all), dirB = dir.out();
    var hdrLen = 48 + dirB.length, len = (hdrLen + comp.length + 3) & ~3;
    var w = new Writer(len + 8);
    w.tag('wOF2').u32(flavor === 'OTTO' ? 0x4F54544F : 0x00010000).u32(len).u16(tags.length).u16(0).u32(sfntSize).u32(comp.length).u16(meta.major).u16(meta.minor).u32(0).u32(0).u32(0).u32(0).u32(0);
    w.bytes(dirB).bytes(comp).pad(4);
    return { bytes: w.out(), rawSize: tot, compSize: comp.length };
  }

  /* ================= 読み戻し検証（sfnt） ================= */
  function parseSfnt(a) {
    var v = new DataView(a.buffer, a.byteOffset, a.byteLength), r = { tables: {}, problems: [] };
    if (a.length < 12) throw new Error('ファイルが短すぎます');
    r.version = v.getUint32(0); var n = v.getUint16(4);
    if (r.version !== 0x00010000 && r.version !== 0x4F54544F) throw new Error('sfntヘッダーが不正です');
    for (var i = 0; i < n; i++) {
      var o = 12 + i * 16, t = String.fromCharCode(a[o], a[o + 1], a[o + 2], a[o + 3]), cs = v.getUint32(o + 4), off = v.getUint32(o + 8), len = v.getUint32(o + 12);
      if (off + len > a.length) throw new Error(t + ' テーブルがファイルの範囲外です');
      var d = a.subarray(off, off + len), c = checksum(d);
      if (t === 'head') { var h = d.slice(); h[8] = h[9] = h[10] = h[11] = 0; c = checksum(h); }
      if (c !== cs) r.problems.push(t + ' のチェックサムが一致しません');
      r.tables[t] = d;
    }
    return r;
  }
  function readBack(a, expect) {
    var f = parseSfnt(a), T = f.tables, out = { problems: f.problems.slice(), info: {} };
    ['head', 'hhea', 'maxp', 'hmtx', 'cmap', 'name', 'OS/2', 'post'].forEach(function (t) { if (!T[t]) out.problems.push(t + ' テーブルがありません'); });
    var cff = f.version === 0x4F54544F;
    if (cff && !T['CFF ']) out.problems.push('CFFテーブルがありません');
    if (!cff && (!T.glyf || !T.loca)) out.problems.push('glyf/locaテーブルがありません');
    if (out.problems.length) return out;
    var head = new DataView(T.head.buffer, T.head.byteOffset, T.head.byteLength), mp = new DataView(T.maxp.buffer, T.maxp.byteOffset, T.maxp.byteLength), hh = new DataView(T.hhea.buffer, T.hhea.byteOffset, T.hhea.byteLength);
    var hm = new DataView(T.hmtx.buffer, T.hmtx.byteOffset, T.hmtx.byteLength), upm = head.getUint16(18), ng = mp.getUint16(4), nh = hh.getUint16(34);
    if (head.getUint32(12) !== 0x5F0F3CF5) out.problems.push('headのマジックナンバーが不正です');
    if (T.hmtx.length < nh * 4) out.problems.push('hmtxが短すぎます');
    out.info = { glyphs: ng, upm: upm };
    if (upm !== expect.upm) out.problems.push('unitsPerEmが一致しません');
    if (ng !== expect.glyphs.length) out.problems.push('グリフ数が一致しません（' + ng + ' / ' + expect.glyphs.length + '）');
    /* cmap */
    var cm = new DataView(T.cmap.buffer, T.cmap.byteOffset, T.cmap.byteLength), nt = cm.getUint16(2), map = new Map(), got = 0;
    var best = null; for (var i = 0; i < nt; i++) { var pid = cm.getUint16(4 + i * 8), eid = cm.getUint16(6 + i * 8), so = cm.getUint32(8 + i * 8); if (pid === 3 && (eid === 10 || (eid === 1 && !best))) best = so; }
    if (best === null) { out.problems.push('Unicode用のcmapがありません'); return out; }
    var fm = cm.getUint16(best);
    if (fm === 4) {
      var sc = cm.getUint16(best + 6) / 2, eo = best + 14, so2 = eo + sc * 2 + 2, dO = so2 + sc * 2, rO = dO + sc * 2;
      for (i = 0; i < sc; i++) { var e = cm.getUint16(eo + i * 2), s = cm.getUint16(so2 + i * 2), d = cm.getUint16(dO + i * 2), ro = cm.getUint16(rO + i * 2); if (s === 0xFFFF) continue; if (ro) { out.problems.push('cmap format4: 未対応のidRangeOffset'); break; } for (var c = s; c <= e; c++) map.set(c, (c + d) & 0xFFFF); }
    } else if (fm === 12) {
      var ng2 = cm.getUint32(best + 12);
      for (i = 0; i < ng2; i++) { var o2 = best + 16 + i * 12, s2 = cm.getUint32(o2), e2 = cm.getUint32(o2 + 4), g2 = cm.getUint32(o2 + 8); for (var c2 = s2; c2 <= e2; c2++) map.set(c2, g2 + c2 - s2); }
    } else out.problems.push('cmapの形式が不明です（' + fm + '）');
    var bad = 0, badAdv = 0, badCont = 0;
    expect.glyphs.forEach(function (g) {
      if (g.cp === null) return;
      if (map.get(g.cp) !== g.gid) { bad++; return; }
      var adv = hm.getUint16(Math.min(g.gid, nh - 1) * 4); if (adv !== g.adv) badAdv++;
    });
    if (bad) out.problems.push('文字コードとグリフの対応が一致しない文字が ' + bad + ' 件あります');
    if (badAdv) out.problems.push('文字幅が一致しないグリフが ' + badAdv + ' 件あります');
    var nMapped = expect.glyphs.filter(function (g) { return g.cp !== null; }).length;
    if (map.size !== nMapped) out.problems.push('cmapの登録数が一致しません（' + map.size + ' / ' + nMapped + '）');
    if (T.COLR) {
      var cv2 = new DataView(T.COLR.buffer, T.COLR.byteOffset, T.COLR.byteLength), nb = cv2.getUint16(2), bo = cv2.getUint32(4), lo2 = cv2.getUint32(8), nl2 = cv2.getUint16(12);
      for (var q = 0; q < nb; q++) { var fl = cv2.getUint16(bo + q * 6 + 2), cn = cv2.getUint16(bo + q * 6 + 4); if (fl + cn > nl2) { out.problems.push('COLRのレイヤー範囲が不正です'); break; } }
      for (q = 0; q < nl2; q++) if (cv2.getUint16(lo2 + q * 4) >= ng) { out.problems.push('COLRが存在しないグリフを参照しています'); break; }
      if (!T.CPAL) out.problems.push('COLRがあるのにCPALがありません');
      out.info.colorGlyphs = nb;
    }
    out.info.mapped = map.size;
    /* glyf: 輪郭数・範囲 */
    if (!cff) {
      var lf = head.getInt16(50), lo = new DataView(T.loca.buffer, T.loca.byteOffset, T.loca.byteLength), gv = new DataView(T.glyf.buffer, T.glyf.byteOffset, T.glyf.byteLength);
      var prevO = 0, nOut = 0;
      for (i = 0; i < ng; i++) {
        var a0 = lf ? lo.getUint32(i * 4) : lo.getUint16(i * 2) * 2, a1 = lf ? lo.getUint32(i * 4 + 4) : lo.getUint16(i * 2 + 2) * 2;
        if (a1 < a0 || a1 > T.glyf.length) { out.problems.push('locaの値が不正です（グリフ ' + i + '）'); break; }
        if (a1 > a0) { nOut++; var nc = gv.getInt16(a0); if (nc <= 0) { out.problems.push('グリフ ' + i + ' の輪郭数が不正です'); break; } }
      }
      out.info.outlined = nOut;
    }
    return out;
  }

  /* 検証用: WOFF/WOFF2のコンテナを読み、含まれるテーブル数などを確認（可能な範囲で展開して照合） */
  function inflate(d) {
    if (typeof DecompressionStream === 'undefined') return Promise.resolve(null);
    var ds = new DecompressionStream('deflate'), w = ds.writable.getWriter(); w.write(d); w.close();
    return new Response(ds.readable).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  function unwoff(a) {
    var v = new DataView(a.buffer, a.byteOffset, a.byteLength);
    if (String.fromCharCode(a[0], a[1], a[2], a[3]) !== 'wOFF') return Promise.reject(new Error('WOFFの署名が不正です'));
    if (v.getUint32(8) !== a.length) return Promise.reject(new Error('WOFFのlengthが実サイズと一致しません'));
    var n = v.getUint16(12), flavor = v.getUint32(4), tabs = {}, jobs = [];
    for (var i = 0; i < n; i++) {
      (function (o) {
        var t = String.fromCharCode(a[o], a[o + 1], a[o + 2], a[o + 3]), off = v.getUint32(o + 4), cl = v.getUint32(o + 8), ol = v.getUint32(o + 12);
        var d = a.subarray(off, off + cl);
        if (cl === ol) { tabs[t] = d.slice(); return; }
        jobs.push(inflate(d).then(function (r) { if (!r) throw new Error('この環境ではWOFFの展開確認ができません'); if (r.length !== ol) throw new Error(t + ' の展開後のサイズが一致しません'); tabs[t] = r; }));
      })(44 + i * 20);
    }
    return Promise.all(jobs).then(function () { return { flavor: flavor, tables: tabs }; });
  }

  FS.builder = {
    prepare: prepare, buildSfnt: buildSfnt, buildWOFF: buildWOFF, buildWOFF2: buildWOFF2, zipStore: zipStore,
    readBack: readBack, parseSfnt: parseSfnt, unwoff: unwoff, assembleSfnt: assembleSfnt, brotliCompress: brotliCompress,
    ttContours: ttContours, STYLE: STYLE, crc32: crc32, zlibCompress: zlibCompress, sanitizePS: sanitizePS
  };
})();

/* ============================================================
 * ===== ファイル: export.js (元 fontstudio-export.js) =====
 * ============================================================ */
;/* Font Studio — export.js : Phase 6 書き出し画面（形式選択・出力前チェック・生成・検証・ダウンロード） */
(function () {
  'use strict';
  var FS = window.FS = window.FS || {};
  var A = null, B = null, esc = FS.esc;
  var root = null, built = false;
  var V = { results: [], busy: false, fontFaces: [], pvFam: null, lastZip: null };
  var DEF = { formats: { ttf: true, otf: false, woff: true, woff2: true }, webBase: 'ttf', style: 'Regular', weight: 400, fsType: 0, emptyGlyphs: 'skip', kerning: true, liga: true, subs: true, legacyKern: true, tol: 0.5, fileName: '', color: true, colorSvg: true };
  var FMT = { ttf: ['TTF', 'TrueType（ほとんどのOS・アプリで使えます）', 'font/ttf'], otf: ['OTF', 'OpenType（CFF形式）', 'font/otf'], woff: ['WOFF', 'Webフォント（zlib圧縮）', 'font/woff'], woff2: ['WOFF2', 'Webフォント（Brotli圧縮）', 'font/woff2'] };

  function P() { return A.project(); }
  function $(s) { return root.querySelector(s); }
  function cfg() {
    var p = P(); p.settings = p.settings || {};
    var c = p.settings.export;
    if (!c || typeof c !== 'object') c = p.settings.export = {};
    Object.keys(DEF).forEach(function (k) { if (c[k] === undefined) c[k] = (typeof DEF[k] === 'object') ? JSON.parse(JSON.stringify(DEF[k])) : DEF[k]; });
    Object.keys(DEF.formats).forEach(function (k) { if (c.formats[k] === undefined) c.formats[k] = DEF.formats[k]; });
    return c;
  }
  function safeName(s) { return (String(s || '').replace(/[\\/:*?"<>|\x00-\x1f]/g, '').trim() || 'font').slice(0, 80); }
  function baseName(c) { var p = P(); return c.fileName ? safeName(c.fileName) : safeName(p.name) + (c.style === 'Regular' ? '' : '-' + c.style.replace(/\s/g, '')); }
  function fmtSize(n) { return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(2) + ' MB'; }
  function hexc(cp) { return 'U+' + FS.hex(cp); }

  /* ---------- 画面の構築 ---------- */
  function build() {
    root = document.getElementById('v-export');
    root.innerHTML = '<div class="exwrap"><div class="exmain">' +
      '<h2>フォントファイルの書き出し</h2>' +
      '<p class="help">いま開いているプロジェクトを、インストールやWebで使える本物のフォントファイルとして書き出します。書き出したあと、ファイルを読み戻して正しく使えるか自動で確認します。</p>' +
      '<div id="exSummary" class="exsum"></div>' +
      '<h3>書き出す形式</h3><div id="exFormats" class="exfmts"></div>' +
      '<h3>フォントの設定</h3><div id="exOpts" class="grid2"></div>' +
      '<h3>出力前のチェック</h3><div id="exCheck" class="excheck"></div>' +
      '<div class="row exgo"><button id="exRun" class="primary">書き出して検証する</button><span id="exProg" class="help"></span></div>' +
      '<div id="exOut"></div>' +
      '<h3>書き出したフォントで文章を表示</h3>' +
      '<p class="help">検証に通ったフォントファイルを、このページに読み込んで表示します（ブラウザが実際のフォントとして読み込んでいます）。</p>' +
      '<textarea id="exText" rows="2" aria-label="表示する文章">あいうえお ABC abc 123\nFont Studioで作ったフォント</textarea>' +
      '<div class="row" style="margin:6px 0"><label class="inline"><input type="range" id="exSize" min="16" max="120" value="48"> <span id="exSizeV">48px</span></label></div>' +
      '<div id="exPv" class="expv" aria-live="polite"></div>' +
      '<h3>Webサイトで使うとき（CSS）</h3><textarea id="exCss" rows="6" readonly aria-label="CSS"></textarea>' +
      '</div></div>';
    root.addEventListener('change', onChange);
    root.addEventListener('input', onInput);
    root.addEventListener('click', onClick);
    built = true;
  }

  function renderSummary() {
    var p = P(), keys = Object.keys(p.glyphs), art = 0, emptyN = 0;
    keys.forEach(function (k) { var g = p.glyphs[k]; if (g.outline && g.outline.length) art++; else emptyN++; });
    $('#exSummary').innerHTML = '<b>' + esc(p.name) + '</b>　登録 ' + keys.length.toLocaleString() + '字（描画あり ' + art.toLocaleString() + '字／空 ' + emptyN.toLocaleString() + '字）　カーニング ' + (p.kerning || []).length + '組　合字 ' + (p.ligatures || []).length + '件　置換 ' + (p.substitutions || []).length + '件';
  }
  function renderFormats() {
    var c = cfg(), h = '';
    Object.keys(FMT).forEach(function (k) {
      h += '<label class="exfmt"><input type="checkbox" data-fmt="' + k + '"' + (c.formats[k] ? ' checked' : '') + '><b>' + FMT[k][0] + '</b><span>' + FMT[k][1] + '</span></label>';
    });
    $('#exFormats').innerHTML = h;
  }
  function renderOpts() {
    var c = cfg(), p = P();
    function sel(key, label, opts) { return '<label><span>' + label + '</span><select data-o="' + key + '">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (String(c[key]) === String(o[0]) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></label>'; }
    function chk(key, label) { return '<label class="inline"><input type="checkbox" data-o="' + key + '"' + (c[key] ? ' checked' : '') + '> ' + esc(label) + '</label>'; }
    $('#exOpts').innerHTML =
      '<label><span>ファイル名（拡張子なし。空なら自動）</span><input type="text" data-o="fileName" value="' + esc(c.fileName) + '" placeholder="' + esc(baseName({ fileName: '', style: c.style })) + '"></label>' +
      sel('style', 'スタイル', [['Regular', 'Regular（標準）'], ['Bold', 'Bold（太字）'], ['Italic', 'Italic（斜体）'], ['Bold Italic', 'Bold Italic']]) +
      '<label><span>ウェイト（100〜900）</span><input type="number" min="100" max="900" step="100" data-o="weight" value="' + c.weight + '"></label>' +
      sel('fsType', '埋め込みの許可（OS/2 fsType）', [[0, '制限なし（インストール可能）'], [4, 'プレビューと印刷のみ'], [8, '編集可能な埋め込み'], [2, '埋め込み禁止']]) +
      sel('webBase', 'WOFF / WOFF2 の中身', [['ttf', 'TrueType（推奨）'], ['otf', 'CFF（OpenType）']]) +
      sel('emptyGlyphs', '描画のないグリフ', [['skip', '書き出さない（空白文字は残す）'], ['keep', '空のグリフとして書き出す']]) +
      '<label><span>曲線の近似の許容誤差（units、TTFのみ）</span><input type="number" min="0.1" max="5" step="0.1" data-o="tol" value="' + c.tol + '"></label>' +
      '<div>' + chk('kerning', 'カーニングを含める（GPOS）') + chk('legacyKern', '古いソフト向けにkernテーブルも入れる') + chk('liga', '合字を含める（GSUB liga）') + chk('subs', 'グリフ置換を含める（GSUB）') + chk('color', 'カラー絵文字を含める（COLR/CPAL）') + chk('colorSvg', 'SVGテーブルも入れる（Safari・Firefox向け）') + '</div>' +
      '<p class="help" style="grid-column:1/-1">フォント名・作者・バージョン・著作権・ライセンスは「設定」画面の値が使われます。現在: ファミリー名「' + esc(p.name) + '」／バージョン ' + esc(p.version) + (p.license ? '／ライセンス記載あり' : '／ライセンス未記入') + '</p>';
  }

  /* ---------- 出力前チェック ---------- */
  function checks() {
    var p = P(), m = p.metrics, out = [], keys = Object.keys(p.glyphs).map(Number), art = 0, over = [], noAdv = 0, big = 0;
    keys.forEach(function (cp) {
      var g = p.glyphs[cp];
      if (g.outline && g.outline.length) {
        art++; var bb = FS.vector.bbox(g.outline);
        if (bb && (bb.maxy > m.ascender + 0.5 || bb.miny < m.descender - 0.5)) over.push(cp);
        if (bb && (Math.abs(bb.maxx) > 32000 || Math.abs(bb.minx) > 32000 || Math.abs(bb.maxy) > 32000 || Math.abs(bb.miny) > 32000)) big++;
      }
      if (!(g.advance > 0) && !(g.outline && g.outline.length === 0)) noAdv++;
    });
    var c = cfg();
    if (!keys.length) out.push(['err', 'グリフが登録されていません。グリフ画面で文字を追加してください。']);
    else if (!art) out.push(['err', '描画データのあるグリフがありません。ピクセル・ベクター・手書き取り込みで文字を作ってください。']);
    if (!Object.keys(c.formats).some(function (k) { return c.formats[k]; })) out.push(['err', '書き出す形式を1つ以上選んでください。']);
    if (keys.length > 65535) out.push(['err', 'グリフ数が65535を超えています（' + keys.length + '）。']);
    if (big) out.push(['err', '座標が大きすぎるグリフが ' + big + ' 個あります。']);
    if (!String(p.name || '').trim()) out.push(['err', 'フォント名が空です。']);
    if (art) out.push(['ok', '描画データのあるグリフ: ' + art.toLocaleString() + '字を書き出します。']);
    if (keys.length && c.emptyGlyphs !== 'keep') { var e = keys.length - art; if (e > 0) out.push(['info', '描画のないグリフ ' + e.toLocaleString() + '字は書き出しません（空白文字を除く）。']); }
    if (keys.indexOf(0x20) < 0 && art) out.push(['warn', '空白文字（U+0020）が登録されていません。文章を表示すると、空白が欠けて見えることがあります。']);
    if (over.length) out.push(['warn', '字形がアセンダー・ディセンダーの範囲からはみ出しているグリフが ' + over.length + '個あります（例: ' + over.slice(0, 8).map(function (cp) { return String.fromCodePoint(cp); }).join(' ') + '）。書き出せますが、行の高さによっては切れて表示されます。']);
    if (!String(p.author || '').trim()) out.push(['info', '作者名が未記入です（設定画面で入力できます）。']);
    if (!String(p.license || '').trim() && !String(p.copyright || '').trim()) out.push(['info', 'ライセンスと著作権が未記入です。配布する場合は設定画面で記入してください。']);
    if (p.sourceFont) out.push(['info', '既存フォント「' + (p.sourceFont.family || p.sourceFont.name) + '」を元にしたプロジェクトです。ヒンティング・色・可変軸など、読み込み時に引き継がなかった情報は書き出されません。元のフォントのライセンス条件（改名の義務など）を確認してください。']);
    var ncol = 0; keys.forEach(function (cp) { if (FS.colorLayers && FS.colorLayers(p.glyphs[cp])) ncol++; });
    if (ncol) out.push([c.color ? 'ok' : 'info', 'カラーグリフ ' + ncol + '個' + (c.color ? 'を、色付きのまま書き出します。' : 'があります（「カラー絵文字を含める」がオフのため単色で書き出します）。')]);
    if (ncol && c.color) out.push(['info', 'カラー表示に対応: Chrome・Edge・Firefox・Windows・Android（COLR）／Safari・Firefox（SVG）。対応しないソフトでは単色の形で表示されます。']);
    var base = keys.filter(function (cp) { return p.glyphs[cp].baseline; }).length;
    if (base) out.push(['info', 'グリフのベースラインのずれは、描画位置がすでに輪郭に反映されているため、書き出しでは追加で適用しません（プレビューと同じ見た目になります）。']);
    var np = (p.kerning || []).filter(function (k) { return keys.indexOf(k.left) < 0 || keys.indexOf(k.right) < 0; }).length;
    if (np) out.push(['warn', 'カーニングのうち ' + np + ' 組は、未登録の文字を含むため書き出されません。']);
    return out;
  }
  function renderCheck() {
    var rows = checks(), icon = { ok: '✔', info: 'ℹ', warn: '⚠', err: '✖' };
    $('#exCheck').innerHTML = rows.map(function (r) { return '<div class="exc ' + r[0] + '"><i>' + icon[r[0]] + '</i><span>' + esc(r[1]) + '</span></div>'; }).join('');
    var bad = rows.some(function (r) { return r[0] === 'err'; });
    $('#exRun').disabled = bad || V.busy;
    return !bad;
  }
  function cssText() {
    var c = cfg(), p = P(), bn = baseName(c), fam = p.name.replace(/"/g, '\\"'), src = [];
    if (c.formats.woff2) src.push("url('" + bn + ".woff2') format('woff2')");
    if (c.formats.woff) src.push("url('" + bn + ".woff') format('woff')");
    if (c.formats.ttf) src.push("url('" + bn + ".ttf') format('truetype')");
    if (c.formats.otf) src.push("url('" + bn + ".otf') format('opentype')");
    var w = c.weight, it = /Italic/.test(c.style) ? 'italic' : 'normal';
    return '@font-face {\n  font-family: "' + fam + '";\n  src: ' + (src.join(',\n       ') || '/* 形式を選んでください */') + ';\n  font-weight: ' + w + ';\n  font-style: ' + it + ';\n  font-display: swap;\n}\n\n.sample { font-family: "' + fam + '", sans-serif; }';
  }

  /* ---------- 生成・検証 ---------- */
  function progress(t) { $('#exProg').textContent = t || ''; }
  function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }

  function runBuild() {
    if (V.busy) return;
    if (!renderCheck()) return;
    var p = P(), c = cfg(), bn = baseName(c), want = Object.keys(FMT).filter(function (k) { return c.formats[k]; });
    V.busy = true; $('#exRun').disabled = true; V.results = []; clearFonts(); $('#exOut').innerHTML = ''; $('#exPv').innerHTML = '';
    var opts = function (fmt) { return { format: fmt, style: c.style, weight: Number(c.weight) || 400, fsType: Number(c.fsType) || 0, emptyGlyphs: c.emptyGlyphs, kerning: c.kerning, liga: c.liga, subs: c.subs, legacyKern: c.legacyKern, tol: Number(c.tol) || 0.5, color: c.color, colorSvg: c.colorSvg }; };
    var cache = {}, errors = [];
    function sfnt(fmt) { if (!cache[fmt]) cache[fmt] = B.buildSfnt(p, opts(fmt)); return cache[fmt]; }
    var chain = Promise.resolve();
    want.forEach(function (k) {
      chain = chain.then(function () { progress(FMT[k][0] + ' を生成しています…'); return tick(); }).then(function () {
        var res = { fmt: k, name: bn + '.' + k, mime: FMT[k][2], ok: false, checks: [], notes: [], bytes: null };
        try {
          if (k === 'ttf' || k === 'otf') {
            var r = sfnt(k); res.bytes = r.bytes; res.notes = r.notes; res.glyphs = r.glyphs; res.sfnt = r;
            var rb = B.readBack(r.bytes, { upm: p.metrics.upm, glyphs: r.glyphs });
            res.checks.push(rb.problems.length ? ['bad', 'ファイル構造: ' + rb.problems.join(' / ')] : ['good', 'ファイル構造・文字コード対応・文字幅・チェックサムを読み戻して確認 (' + rb.info.glyphs.toLocaleString() + 'グリフ)']);
            return finish(res, r, k);
          }
          var base = sfnt(c.webBase), flavor = base.flavor; res.sfnt = base; res.glyphs = base.glyphs; res.notes = base.notes;
          if (k === 'woff') {
            return B.buildWOFF(base.tables, flavor, { major: 1, minor: 0 }).then(function (w) {
              res.bytes = w.bytes; res.checks.push(['good', 'zlib圧縮: ' + w.compressed + '/' + w.tables + ' テーブル（圧縮で小さくなったものだけ圧縮）']);
              if (w.compressed === 0 && typeof CompressionStream === 'undefined') res.notes = res.notes.concat(['このブラウザは圧縮に未対応のため、WOFFは無圧縮テーブルで出力しました（形式としては有効です）']);
              return B.unwoff(w.bytes).then(function (u) {
                var same = Object.keys(base.tables).every(function (t) { var a = u.tables[t], b = base.tables[t]; if (!a || a.length !== b.length) return false; for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; });
                res.checks.push(same ? ['good', 'WOFFを展開して元のフォントデータと一致することを確認'] : ['bad', '展開したデータが元と一致しません']);
                var rb2 = B.readBack(B.assembleSfnt(flavor, u.tables), { upm: p.metrics.upm, glyphs: base.glyphs });
                res.checks.push(rb2.problems.length ? ['bad', '展開後の構造: ' + rb2.problems.join(' / ')] : ['good', '展開後のフォントを読み戻して確認']);
              }, function (e) { res.checks.push(['warn', 'WOFFの展開確認はできませんでした: ' + e.message]); }).then(function () { return finish(res, base, k); });
            });
          }
          var w2 = B.buildWOFF2(base.tables, flavor, { major: 1, minor: 0 });
          res.bytes = w2.bytes;
          var dv = new DataView(w2.bytes.buffer, w2.bytes.byteOffset, w2.bytes.byteLength);
          var sig = String.fromCharCode(w2.bytes[0], w2.bytes[1], w2.bytes[2], w2.bytes[3]);
          res.checks.push(sig === 'wOF2' && dv.getUint32(8) === w2.bytes.length && dv.getUint16(12) === Object.keys(base.tables).length ? ['good', 'WOFF2ヘッダー（署名・全体の長さ・テーブル数）を確認'] : ['bad', 'WOFF2ヘッダーが不正です']);
          res.checks.push(['good', 'Brotli圧縮: ' + fmtSize(w2.rawSize) + ' → ' + fmtSize(w2.compSize) + '（glyf/locaは無変換で格納）']);
          return finish(res, base, k);
        } catch (e) {
          res.checks.push(['bad', '生成に失敗しました: ' + (e && e.message || e)]); res.fatal = true; V.results.push(res); return null;
        }
      });
    });
    chain.then(function () { progress('ブラウザで読み込みテストをしています…'); return tick(); }).then(function () {
      return Promise.all(V.results.filter(function (r) { return r.bytes; }).map(browserTest));
    }).then(function () {
      V.results.forEach(function (r) { r.ok = !!r.bytes && !r.checks.some(function (x) { return x[0] === 'bad'; }); });
      V.busy = false; progress(''); renderCheck(); renderOut(); showPreview();
      var okN = V.results.filter(function (r) { return r.ok; }).length;
      A.toast(okN + '/' + V.results.length + ' 件の検証に合格しました', okN !== V.results.length);
      A.markDirty();
    }).catch(function (e) {
      V.busy = false; progress(''); renderCheck(); A.toast('書き出しに失敗しました: ' + (e && e.message || e), true);
    });

    function finish(res, r, k) {
      var ci = res.sfnt && res.sfnt.customInfo;
      if (ci && (ci.pua || ci.un)) res.checks.push(['good', '独自グリフを収録: 私用領域(PUA)に割り当て ' + ci.pua + '個（そのコードで入力可能）／割り当てなし ' + ci.un + '個（cmapなし）' + (ci.named ? '／グリフ名 ' + ci.named + '個をpostテーブルに収録' : '')]);
      V.results.push(res); return null;
    }
  }

  /* ブラウザの読み込みテスト: FontFaceで実際に読み込み、字形をキャンバスに描いて元の輪郭と照合 */
  function browserTest(res) {
    var fam = 'FSVerify' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), p = P();
    if (typeof FontFace === 'undefined') { res.checks.push(['warn', 'このブラウザではFontFaceが使えないため、読み込みテストはできませんでした']); return Promise.resolve(); }
    var ff;
    try { ff = new FontFace(fam, res.bytes.buffer.slice(res.bytes.byteOffset, res.bytes.byteOffset + res.bytes.byteLength)); } catch (e) { res.checks.push(['bad', 'ブラウザがフォントを受け付けませんでした: ' + e.message]); return Promise.resolve(); }
    return ff.load().then(function () {
      document.fonts.add(ff); V.fontFaces.push(ff); res.family = fam;
      res.checks.push(['good', 'ブラウザ（フォント検証付き）で実際にフォントとして読み込めました']);
      var colorTest = Promise.resolve();
      if (res.sfnt && res.sfnt.colorCps && res.sfnt.colorCps.length) {
        var ccp = res.sfnt.colorCps[0], ch0 = String.fromCodePoint(ccp);
        colorTest = document.fonts.load('64px "' + fam + '"', ch0).then(function () {
          var cv = document.createElement('canvas'); cv.width = cv.height = 160; var cx = cv.getContext('2d', { willReadFrequently: true });
          cx.fillStyle = '#000'; cx.font = '100px "' + fam + '"'; cx.textBaseline = 'alphabetic'; cx.fillText(ch0, 20, 110);
          var d = cx.getImageData(0, 0, 160, 160).data, col = 0, any = 0;
          for (var i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { any++; if (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 40) col++; }
          res.checks.push(col > 20 ? ['good', 'カラー表示の確認: 「' + ch0 + '」を実際のフォントで描画し、色付きで表示されました（' + res.sfnt.colors + '個のカラーグリフ）'] : ['warn', 'カラー表示の確認: このブラウザでは色が表示されませんでした（ブラウザがCOLRに対応していない可能性があります）']);
        });
      }
      var G = (res.glyphs || []).filter(function (g) { return g.cp !== null && g.outline && g.outline.length; });
      if (!G.length) return colorTest;
      var pick = [G[0], G[Math.floor(G.length / 2)], G[G.length - 1]].filter(function (g, i, a) { return a.indexOf(g) === i; });
      return colorTest.then(function () { return document.fonts.load('64px "' + fam + '"', pick.map(function (g) { return String.fromCodePoint(g.cp); }).join('')).then(function () {
        var worst = 1, bad = 0;
        pick.forEach(function (g) { var s = compareGlyph(fam, g, p.metrics); if (s < worst) worst = s; if (s < 0.85) bad++; });
        res.checks.push(bad ? ['bad', '字形の照合: ' + bad + '字が元の形と大きく違います（一致率 最低 ' + Math.round(worst * 100) + '%）'] : ['good', '字形の照合: 見本' + pick.length + '字を実際のフォントで描画し、元の輪郭と一致（最低 ' + Math.round(worst * 100) + '%）']);
      }); });
    }).catch(function (e) { res.checks.push(['bad', 'ブラウザがこのフォントを読み込めませんでした: ' + (e && e.message || e)]); });
  }
  function compareGlyph(fam, g, m) {
    var S = 160, em = m.upm, px = 100, sc = px / em, W = S, H = S, base = 118;
    function mk() { var cv = document.createElement('canvas'); cv.width = W; cv.height = H; return cv; }
    var a = mk(), ca = a.getContext('2d', { willReadFrequently: true }), b = mk(), cb = b.getContext('2d', { willReadFrequently: true });
    ca.fillStyle = '#000'; ca.font = px + 'px "' + fam + '"'; ca.textBaseline = 'alphabetic'; ca.fillText(String.fromCodePoint(g.cp), 20, base);
    cb.fillStyle = '#000'; FS.pixel.drawOutline(cb, g.outline, 20, base, sc);
    var da = ca.getImageData(0, 0, W, H).data, db = cb.getImageData(0, 0, W, H).data, inter = 0, uni = 0;
    for (var i = 3; i < da.length; i += 4) { var x = da[i] > 127, y = db[i] > 127; if (x && y) inter++; if (x || y) uni++; }
    return uni ? inter / uni : 1;
  }
  function clearFonts() { V.fontFaces.forEach(function (f) { try { document.fonts.delete(f); } catch (e) { } }); V.fontFaces = []; }

  /* ---------- 結果表示 ---------- */
  function renderOut() {
    var h = '';
    var allOk = V.results.length && V.results.every(function (r) { return r.ok; });
    V.results.forEach(function (r, i) {
      var cls = r.ok ? 'ok' : 'ng';
      h += '<div class="exres ' + cls + '"><div class="exhead"><b>' + esc(r.name) + '</b><span>' + (r.bytes ? fmtSize(r.bytes.length) : '') + '</span><span class="exbadge ' + cls + '">' + (r.ok ? '検証OK' : '検証NG') + '</span>' +
        (r.ok ? '<button data-dl="' + i + '" class="primary">ダウンロード</button>' : '') + '</div>';
      r.checks.forEach(function (x) { h += '<div class="exc ' + (x[0] === 'good' ? 'ok' : x[0] === 'bad' ? 'err' : 'warn') + '"><i>' + (x[0] === 'good' ? '✔' : x[0] === 'bad' ? '✖' : '⚠') + '</i><span>' + esc(x[1]) + '</span></div>'; });
      if (!r.ok) h += '<div class="exc err"><i>✖</i><span>検証に合格しなかったため、このファイルはダウンロードできません（壊れたフォントを渡さないための仕様です）。</span></div>';
      h += '</div>';
    });
    var notes = {}; V.results.forEach(function (r) { (r.notes || []).forEach(function (n) { notes[n] = 1; }); });
    var nl = Object.keys(notes);
    if (nl.length) h += '<div class="excheck">' + nl.map(function (n) { return '<div class="exc warn"><i>⚠</i><span>' + esc(n) + '</span></div>'; }).join('') + '</div>';
    var first = V.results.filter(function (r) { return r.sfnt; })[0];
    if (first) h += '<p class="help">書き出したグリフ: ' + first.glyphs.length.toLocaleString() + '個（.notdefを含む）／カーニング ' + first.sfnt.pairs + '組／PostScript名 ' + esc(first.sfnt.ps) + '</p>';
    var okList = V.results.filter(function (r) { return r.ok; });
    if (okList.length > 1) h += '<div class="row"><button data-zip="1">検証OKのファイルをZIPでまとめてダウンロード</button></div>';
    if (allOk) h += '<p class="help">すべてのファイルが検証に合格しました。TTF/OTFはダブルクリックでインストールできます。</p>';
    $('#exOut').innerHTML = h;
  }
  function download(name, bytes, mime) {
    var blob = new Blob([bytes], { type: mime || 'application/octet-stream' }), u = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
  }
  function downloadZip() {
    var c = cfg(), p = P(), ok = V.results.filter(function (r) { return r.ok; });
    if (!ok.length) return;
    var files = ok.map(function (r) { return { name: r.name, data: r.bytes }; });
    var info = [p.name + ' v' + p.version, p.author ? '作者: ' + p.author : '', p.copyright ? '著作権: ' + p.copyright : '', p.license ? 'ライセンス: ' + p.license : '', '', '--- Webで使うCSS ---', cssText(), ''].filter(function (x, i) { return x !== '' || i > 3; }).join('\r\n');
    files.push({ name: 'README.txt', data: new TextEncoder().encode(info) });
    try { download(baseName(c) + '-fonts.zip', B.zipStore(files), 'application/zip'); A.toast('ZIPを書き出しました'); } catch (e) { A.toast('ZIPの作成に失敗しました: ' + e.message, true); }
  }

  function showPreview() {
    var ok = V.results.filter(function (r) { return r.ok && r.family; })[0];
    var el = $('#exPv');
    if (!ok) { el.innerHTML = '<p class="help">検証に合格したフォントがないため、表示できません。</p>'; V.pvFam = null; return; }
    V.pvFam = ok.family; applyPreview();
  }
  function applyPreview() {
    var el = $('#exPv'), t = $('#exText').value, s = $('#exSize').value;
    $('#exSizeV').textContent = s + 'px';
    if (!V.pvFam) { el.innerHTML = '<p class="help">「書き出して検証する」を実行すると、ここに表示されます。</p>'; return; }
    el.style.fontFamily = '"' + V.pvFam + '", sans-serif'; el.style.fontSize = s + 'px'; el.textContent = t;
  }

  /* ---------- イベント ---------- */
  function onChange(e) {
    var t = e.target, c = cfg();
    if (t.dataset.fmt) { c.formats[t.dataset.fmt] = t.checked; }
    else if (t.dataset.o) {
      var k = t.dataset.o, v;
      if (t.type === 'checkbox') v = t.checked;
      else if (t.type === 'number') {
        v = Number(t.value);
        if (!isFinite(v)) { A.toast('数値を入力してください', true); t.value = c[k]; return; }
        if (k === 'weight') { v = Math.max(100, Math.min(900, Math.round(v / 100) * 100)); t.value = v; }
        if (k === 'tol') { v = Math.max(0.1, Math.min(5, v)); t.value = v; }
      } else v = t.value;
      if (k === 'fileName') v = String(v).replace(/[\\/:*?"<>|]/g, '').trim();
      if (k === 'fsType') v = Number(v);
      c[k] = v;
      if (k === 'style') { c.weight = /Bold/.test(v) ? 700 : 400; renderOpts(); }
    } else return;
    A.markDirty(); renderCheck(); $('#exCss').value = cssText();
    var ph = $('#exOpts [data-o="fileName"]'); if (ph) ph.placeholder = baseName({ fileName: '', style: c.style });
  }
  function onInput(e) { if (e.target.id === 'exText' || e.target.id === 'exSize') applyPreview(); }
  function onClick(e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.id === 'exRun') runBuild();
    else if (b.dataset.dl !== undefined) { var r = V.results[+b.dataset.dl]; if (r && r.ok) download(r.name, r.bytes, r.mime); }
    else if (b.dataset.zip) downloadZip();
  }

  function show() {
    if (!built) build();
    clearFonts(); V.results = []; V.pvFam = null;
    renderSummary(); renderFormats(); renderOpts(); renderCheck(); $('#exOut').innerHTML = ''; $('#exCss').value = cssText(); applyPreview();
  }
  FS.Export = {
    init: function (app) { A = app; B = FS.builder; },
    show: show, hide: function () { clearFonts(); },
    reset: function () { V.results = []; }
  };
})();

/* ============================================================
 * ===== ファイル: font-import.js (元 fontstudio-font-import.js) =====
 * ============================================================ */
;/* Font Studio — font-import.js : 既存フォント(TTF/OTF/WOFF)の読み込み・改造（一括変形・元との比較・復元） */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis;
  var FS = root.FS = root.FS || {};
  var A = null, esc = function (s) { return FS.esc ? FS.esc(s) : String(s); };

  /* ================= バイト読み取り ================= */
  function DV(a) { return new DataView(a.buffer, a.byteOffset, a.byteLength); }
  function tagAt(a, o) { return String.fromCharCode(a[o], a[o + 1], a[o + 2], a[o + 3]); }

  function readTables(a) {
    if (a.length < 12) throw new Error('ファイルが小さすぎます');
    var sig = tagAt(a, 0), base = 0;
    if (sig === 'wOF2') return Promise.reject(new Error('WOFF2は読み込めません（Brotliの展開機能がないため）。TTF・OTF・WOFFのファイルを選んでください。'));
    if (sig === 'wOFF') return FS.builder.unwoff(a).then(function (u) { return { tables: u.tables, flavor: u.flavor === 0x4F54544F ? 'otf' : 'ttf', container: 'WOFF' }; });
    if (sig === 'ttcf') { base = DV(a).getUint32(12); sig = null; }
    var v = DV(a), ver = v.getUint32(base);
    if (ver !== 0x00010000 && ver !== 0x4F54544F && ver !== 0x74727565) throw new Error('TrueType / OpenType フォントではありません（形式が不明です）');
    var n = v.getUint16(base + 4), T = {};
    for (var i = 0; i < n; i++) {
      var o = base + 12 + i * 16, t = tagAt(a, o), off = v.getUint32(o + 8), len = v.getUint32(o + 12);
      if (off + len > a.length) throw new Error(t + ' テーブルがファイルの範囲外です（壊れたフォントの可能性）');
      T[t] = a.subarray(off, off + len);
    }
    return Promise.resolve({ tables: T, flavor: ver === 0x4F54544F ? 'otf' : 'ttf', container: sig === null ? 'TTC（先頭のフォント）' : 'sfnt' });
  }

  /* ================= TrueType 輪郭 ================= */
  function ttContour(pts) {
    var n = pts.length; if (n < 2) return null;
    var s = -1, i; for (i = 0; i < n; i++) if (pts[i].on) { s = i; break; }
    var seq;
    if (s < 0) seq = [{ x: (pts[n - 1].x + pts[0].x) / 2, y: (pts[n - 1].y + pts[0].y) / 2, on: true }].concat(pts);
    else seq = pts.slice(s).concat(pts.slice(0, s));
    var anchors = [{ x: seq[0].x, y: seq[0].y }], cur = anchors[0], ctrl = null, len = seq.length;
    function quad(A0, C, B) { A0.ox = A0.x + 2 / 3 * (C.x - A0.x); A0.oy = A0.y + 2 / 3 * (C.y - A0.y); B.ix = B.x + 2 / 3 * (C.x - B.x); B.iy = B.y + 2 / 3 * (C.y - B.y); }
    for (i = 1; i <= len; i++) {
      var p = i < len ? seq[i] : seq[0];
      if (p.on) {
        var B = i === len ? anchors[0] : { x: p.x, y: p.y };
        if (ctrl) { quad(cur, ctrl, B); ctrl = null; }
        if (i < len) anchors.push(B); cur = B;
      } else {
        if (ctrl) { var B2 = { x: (ctrl.x + p.x) / 2, y: (ctrl.y + p.y) / 2 }; quad(cur, ctrl, B2); anchors.push(B2); cur = B2; }
        ctrl = p;
      }
    }
    return anchors.length >= 2 ? { closed: true, nodes: anchors } : null;
  }
  function glyfPoints(F, gid, depth) {
    var T = F.T; if (gid < 0 || gid >= F.numGlyphs) return [];
    var a0 = F.loca(gid), a1 = F.loca(gid + 1); if (a1 <= a0 || depth > 8) return [];
    var g = DV(T.glyf), o = a0, nc = g.getInt16(o); o += 10;
    var out = [], i;
    if (nc >= 0) {
      var ends = []; for (i = 0; i < nc; i++) { ends.push(g.getUint16(o)); o += 2; }
      var np = nc ? ends[nc - 1] + 1 : 0, il = g.getUint16(o); o += 2 + il;
      var flags = [];
      while (flags.length < np) { var f = T.glyf[o++]; flags.push(f); if (f & 8) { var r = T.glyf[o++]; while (r-- > 0 && flags.length < np) flags.push(f); } }
      var xs = [], ys = [], v = 0;
      for (i = 0; i < np; i++) { var f1 = flags[i]; if (f1 & 2) { var d = T.glyf[o++]; v += (f1 & 16) ? d : -d; } else if (!(f1 & 16)) { v += g.getInt16(o); o += 2; } xs.push(v); }
      v = 0;
      for (i = 0; i < np; i++) { var f2 = flags[i]; if (f2 & 4) { var d2 = T.glyf[o++]; v += (f2 & 32) ? d2 : -d2; } else if (!(f2 & 32)) { v += g.getInt16(o); o += 2; } ys.push(v); }
      var st = 0;
      for (var c = 0; c < nc; c++) { var pts = []; for (i = st; i <= ends[c]; i++) pts.push({ x: xs[i], y: ys[i], on: !!(flags[i] & 1) }); out.push(pts); st = ends[c] + 1; }
    } else {
      var more = true;
      while (more) {
        var fl = g.getUint16(o), ci = g.getUint16(o + 2), dx = 0, dy = 0; o += 4;
        if (fl & 1) { if (fl & 2) { dx = g.getInt16(o); dy = g.getInt16(o + 2); } else F.warn.pointMatch = true; o += 4; }
        else { if (fl & 2) { dx = g.getInt8(o); dy = g.getInt8(o + 1); } else F.warn.pointMatch = true; o += 2; }
        var a = 1, b = 0, c2 = 0, d3 = 1;
        if (fl & 8) { a = d3 = g.getInt16(o) / 16384; o += 2; }
        else if (fl & 0x40) { a = g.getInt16(o) / 16384; d3 = g.getInt16(o + 2) / 16384; o += 4; }
        else if (fl & 0x80) { a = g.getInt16(o) / 16384; b = g.getInt16(o + 2) / 16384; c2 = g.getInt16(o + 4) / 16384; d3 = g.getInt16(o + 6) / 16384; o += 8; }
        glyfPoints(F, ci, depth + 1).forEach(function (pts) {
          out.push(pts.map(function (p) { return { x: a * p.x + c2 * p.y + dx, y: b * p.x + d3 * p.y + dy, on: p.on }; }));
        });
        more = !!(fl & 0x20);
      }
    }
    return out;
  }

  /* ================= CFF ================= */
  function cffIndex(a, o) {
    var v = DV(a), n = v.getUint16(o); if (!n) return { items: [], end: o + 2 };
    var os = a[o + 2], offs = [], p = o + 3, i;
    function ro(q) { var r = 0; for (var k = 0; k < os; k++) r = r * 256 + a[q + k]; return r; }
    for (i = 0; i <= n; i++) offs.push(ro(p + i * os));
    var base = p + (n + 1) * os - 1, items = [];
    for (i = 0; i < n; i++) items.push(a.subarray(base + offs[i], base + offs[i + 1]));
    return { items: items, end: base + offs[n] };
  }
  function cffDict(a) {
    var d = {}, st = [], i = 0;
    while (i < a.length) {
      var b = a[i++];
      if (b <= 21) { var op = b; if (b === 12) op = 1200 + a[i++]; d[op] = st; st = []; }
      else if (b === 28) { st.push((a[i] << 8 | a[i + 1]) << 16 >> 16); i += 2; }
      else if (b === 29) { st.push((a[i] << 24 | a[i + 1] << 16 | a[i + 2] << 8 | a[i + 3])); i += 4; }
      else if (b === 30) { var s = ''; for (;;) { var by = a[i++], hi = by >> 4, lo = by & 15, done = false;[hi, lo].forEach(function (nb) { if (done) return; if (nb === 15) done = true; else s += nb < 10 ? nb : nb === 10 ? '.' : nb === 11 ? 'E' : nb === 12 ? 'E-' : nb === 14 ? '-' : ''; }); if (done || i >= a.length) break; } st.push(parseFloat(s) || 0); }
      else if (b >= 32 && b <= 246) st.push(b - 139);
      else if (b >= 247 && b <= 250) st.push((b - 247) * 256 + a[i++] + 108);
      else if (b >= 251 && b <= 254) st.push(-(b - 251) * 256 - a[i++] - 108);
    }
    return d;
  }
  function bias(n) { return n < 1240 ? 107 : n < 33900 ? 1131 : 32768; }
  function parseCFF(a) {
    var hdr = a[2], name = cffIndex(a, hdr), top = cffIndex(a, name.end), strs = cffIndex(a, top.end), gs = cffIndex(a, strs.end);
    var td = cffDict(top.items[0]), cs = cffIndex(a, td[17][0]), C = { cs: cs.items, gsubrs: gs.items, fds: [], fdsel: null, n: cs.items.length };
    function priv(d) {
      var p = d[18]; if (!p) return { subrs: [] };
      var pd = cffDict(a.subarray(p[1], p[1] + p[0])), subrs = pd[19] ? cffIndex(a, p[1] + pd[19][0]).items : [];
      return { subrs: subrs };
    }
    if (td[1236]) { /* CID */
      var fa = cffIndex(a, td[1236][0]); fa.items.forEach(function (it) { C.fds.push(priv(cffDict(it))); });
      var fo = td[1237] ? td[1237][0] : 0;
      if (fo) {
        var fmt = a[fo], sel = new Uint8Array(C.n);
        if (fmt === 0) for (var i = 0; i < C.n; i++) sel[i] = a[fo + 1 + i];
        else if (fmt === 3) { var nr = a[fo + 1] << 8 | a[fo + 2], q = fo + 3; for (var r = 0; r < nr; r++) { var first = a[q] << 8 | a[q + 1], fd = a[q + 2], nx = a[q + 3] << 8 | a[q + 4]; for (var g = first; g < nx && g < C.n; g++) sel[g] = fd; q += 3; } }
        C.fdsel = sel;
      }
    } else C.fds.push(priv(td));
    return C;
  }
  function cffGlyph(C, gid) {
    var code = C.cs[gid]; if (!code) return [];
    var fd = C.fds[C.fdsel ? C.fdsel[gid] : 0] || C.fds[0] || { subrs: [] }, subrs = fd.subrs;
    var st = [], x = 0, y = 0, nst = 0, haveW = false, contours = [], cur = null, ended = false;
    function closeC() {
      if (!cur) return; var N = cur.nodes;
      if (N.length > 1) { var f = N[0], l = N[N.length - 1]; if (Math.abs(f.x - l.x) < 1e-6 && Math.abs(f.y - l.y) < 1e-6) { if (l.ix !== undefined) { f.ix = l.ix; f.iy = l.iy; } N.pop(); } }
      if (N.length >= 2) {
        cur.nodes = N.reverse().map(function (n) { var m = { x: n.x, y: n.y }; if (n.ox !== undefined) { m.ix = n.ox; m.iy = n.oy; } if (n.ix !== undefined) { m.ox = n.ix; m.oy = n.iy; } return m; });
        contours.push(cur);
      }
      cur = null;
    }
    function mv(dx, dy) { closeC(); x += dx; y += dy; cur = { closed: true, nodes: [{ x: x, y: y }] }; }
    function ln(dx, dy) { if (!cur) mv(0, 0); x += dx; y += dy; cur.nodes.push({ x: x, y: y }); }
    function cv(a, b, c, d, e, f) {
      if (!cur) mv(0, 0);
      var p = cur.nodes[cur.nodes.length - 1], x1 = x + a, y1 = y + b, x2 = x1 + c, y2 = y1 + d; x = x2 + e; y = y2 + f;
      p.ox = x1; p.oy = y1; cur.nodes.push({ x: x, y: y, ix: x2, iy: y2 });
    }
    function wid(expect) { if (!haveW) { haveW = true; if (expect === -1 ? st.length % 2 === 1 : st.length > expect) st.shift(); } }
    function run(c, depth) {
      var i = 0;
      while (i < c.length && !ended) {
        var b = c[i++], s = st;
        if (b >= 32 || b === 28) {
          if (b === 28) { s.push((c[i] << 8 | c[i + 1]) << 16 >> 16); i += 2; }
          else if (b <= 246) s.push(b - 139);
          else if (b <= 250) s.push((b - 247) * 256 + c[i++] + 108);
          else if (b <= 254) s.push(-(b - 251) * 256 - c[i++] - 108);
          else { s.push((c[i] << 24 | c[i + 1] << 16 | c[i + 2] << 8 | c[i + 3]) / 65536); i += 4; }
          continue;
        }
        var k;
        switch (b) {
          case 1: case 3: case 18: case 23: wid(-1); nst += s.length >> 1; st = []; break;
          case 19: case 20: wid(-1); nst += s.length >> 1; st = []; i += (nst + 7) >> 3; break;
          case 21: wid(2); mv(s[0] || 0, s[1] || 0); st = []; break;
          case 22: wid(1); mv(s[0] || 0, 0); st = []; break;
          case 4: wid(1); mv(0, s[0] || 0); st = []; break;
          case 5: for (k = 0; k + 1 < s.length; k += 2) ln(s[k], s[k + 1]); st = []; break;
          case 6: case 7: { var h = b === 6; for (k = 0; k < s.length; k++) { if (h) ln(s[k], 0); else ln(0, s[k]); h = !h; } st = []; break; }
          case 8: for (k = 0; k + 5 < s.length; k += 6) cv(s[k], s[k + 1], s[k + 2], s[k + 3], s[k + 4], s[k + 5]); st = []; break;
          case 24: for (k = 0; k + 7 < s.length; k += 6) cv(s[k], s[k + 1], s[k + 2], s[k + 3], s[k + 4], s[k + 5]); ln(s[k], s[k + 1]); st = []; break;
          case 25: for (k = 0; k + 7 < s.length; k += 2) ln(s[k], s[k + 1]); cv(s[k], s[k + 1], s[k + 2], s[k + 3], s[k + 4], s[k + 5]); st = []; break;
          case 26: { var dx1 = 0; k = 0; if (s.length % 2) { dx1 = s[0]; k = 1; } for (; k + 3 < s.length; k += 4) { cv(dx1, s[k], s[k + 1], s[k + 2], 0, s[k + 3]); dx1 = 0; } st = []; break; }
          case 27: { var dy1 = 0; k = 0; if (s.length % 2) { dy1 = s[0]; k = 1; } for (; k + 3 < s.length; k += 4) { cv(s[k], dy1, s[k + 1], s[k + 2], s[k + 3], 0); dy1 = 0; } st = []; break; }
          case 30: case 31: {
            var hz = b === 31; k = 0;
            while (k + 4 <= s.length) { var last = (s.length - k === 5) ? s[k + 4] : 0; if (hz) cv(s[k], 0, s[k + 1], s[k + 2], last, s[k + 3]); else cv(0, s[k], s[k + 1], s[k + 2], s[k + 3], last); hz = !hz; k += 4; }
            st = []; break;
          }
          case 10: { var sub = subrs[s.pop() + bias(subrs.length)]; if (sub && depth < 12) run(sub, depth + 1); break; }
          case 29: { var gsub = C.gsubrs[s.pop() + bias(C.gsubrs.length)]; if (gsub && depth < 12) run(gsub, depth + 1); break; }
          case 11: return;
          case 14: wid(s.length === 1 || s.length === 5 ? 0 : 99); closeC(); ended = true; st = []; return;
          case 12: {
            var b2 = c[i++];
            if (b2 === 35) { cv(s[0], s[1], s[2], s[3], s[4], s[5]); cv(s[6], s[7], s[8], s[9], s[10], s[11]); }
            else if (b2 === 34) { cv(s[0], 0, s[1], s[2], s[3], 0); cv(s[4], 0, s[5], -s[2], s[6], 0); }
            else if (b2 === 36) { cv(s[0], s[1], s[2], s[3], s[4], 0); cv(s[5], 0, s[6], s[7], s[8], -(s[1] + s[3] + s[7])); }
            else if (b2 === 37) {
              var sx = s[0] + s[2] + s[4] + s[6] + s[8], sy = s[1] + s[3] + s[5] + s[7] + s[9], l1, l2;
              if (Math.abs(sx) > Math.abs(sy)) { l1 = s[10]; l2 = -sy; } else { l1 = -sx; l2 = s[10]; }
              cv(s[0], s[1], s[2], s[3], s[4], s[5]); cv(s[6], s[7], s[8], s[9], l1, l2);
            }
            st = []; break;
          }
          default: st = []; break;
        }
      }
    }
    try { run(code, 0); } catch (e) { /* 壊れたグリフは空にする */ }
    closeC();
    return contours;
  }

  /* ================= フォント全体の読み取り ================= */
  function nameStr(T) {
    var out = {}; if (!T.name) return out;
    var v = DV(T.name), n = v.getUint16(2), so = v.getUint16(4), best = {};
    for (var i = 0; i < n; i++) {
      var o = 6 + i * 12, pid = v.getUint16(o), eid = v.getUint16(o + 2), lid = v.getUint16(o + 4), id = v.getUint16(o + 6), len = v.getUint16(o + 8), off = v.getUint16(o + 10);
      var rank = pid === 3 && lid === 0x409 ? 3 : pid === 3 ? 2 : pid === 0 ? 2 : pid === 1 && lid === 0 ? 1 : 0;
      if (!rank || (best[id] && best[id] >= rank)) continue;
      var d = T.name.subarray(so + off, so + off + len), s = '';
      if (pid === 1) for (var k = 0; k < d.length; k++) s += String.fromCharCode(d[k]);
      else for (k = 0; k + 1 < d.length; k += 2) s += String.fromCharCode(d[k] << 8 | d[k + 1]);
      out[id] = s; best[id] = rank;
    }
    return out;
  }
  function parseCmap(T) {
    var map = new Map(); if (!T.cmap) return map;
    var v = DV(T.cmap), n = v.getUint16(2), pick = null, rank = -1;
    for (var i = 0; i < n; i++) {
      var pid = v.getUint16(4 + i * 8), eid = v.getUint16(6 + i * 8), off = v.getUint32(8 + i * 8), fm = off < T.cmap.length ? v.getUint16(off) : -1;
      var r = (pid === 3 && eid === 10 && fm === 12) ? 5 : (pid === 0 && fm === 12) ? 4 : (pid === 3 && eid === 1 && fm === 4) ? 3 : (pid === 0 && fm === 4) ? 2 : -1;
      if (r > rank) { rank = r; pick = off; }
    }
    if (pick === null) throw new Error('Unicodeの文字コード表（cmap）が見つかりません');
    var fmt = v.getUint16(pick), c;
    if (fmt === 4) {
      var sc = v.getUint16(pick + 6) / 2, eo = pick + 14, so = eo + sc * 2 + 2, dO = so + sc * 2, rO = dO + sc * 2;
      for (i = 0; i < sc; i++) {
        var e = v.getUint16(eo + i * 2), s = v.getUint16(so + i * 2), d = v.getUint16(dO + i * 2), ro = v.getUint16(rO + i * 2);
        for (c = s; c <= e && c !== 0xFFFF; c++) {
          var g; if (ro === 0) g = (c + d) & 0xFFFF; else { var p = rO + i * 2 + ro + (c - s) * 2; if (p + 1 >= T.cmap.length) continue; g = v.getUint16(p); if (g) g = (g + d) & 0xFFFF; }
          if (g) map.set(c, g);
        }
      }
    } else {
      var ng = v.getUint32(pick + 12);
      for (i = 0; i < ng; i++) { var o2 = pick + 16 + i * 12, s2 = v.getUint32(o2), e2 = v.getUint32(o2 + 4), g2 = v.getUint32(o2 + 8); if (e2 - s2 > 0x20000) continue; for (c = s2; c <= e2; c++) if (g2 + c - s2) map.set(c, g2 + c - s2); }
    }
    return map;
  }
  function valueXAdv(fmt, v, o) { /* ValueRecord から XAdvance を読む。{x, size} */
    var size = 0, xa = 0, k;
    for (k = 0; k < 8; k++) if (fmt & (1 << k)) { if (1 << k === 4) xa = v.getInt16(o + size); size += 2; }
    return { x: xa, size: size };
  }
  function classOf(v, o) {
    var map = new Map(), fm = v.getUint16(o);
    if (fm === 1) { var sg = v.getUint16(o + 2), n = v.getUint16(o + 4); for (var i = 0; i < n; i++) map.set(sg + i, v.getUint16(o + 6 + i * 2)); }
    else { var rc = v.getUint16(o + 2); for (i = 0; i < rc; i++) { var s = v.getUint16(o + 4 + i * 6), e = v.getUint16(o + 6 + i * 6), c = v.getUint16(o + 8 + i * 6); for (var g = s; g <= e; g++) map.set(g, c); } }
    return map;
  }
  function covList(v, o) {
    var fm = v.getUint16(o), out = [];
    if (fm === 1) { var n = v.getUint16(o + 2); for (var i = 0; i < n; i++) out.push(v.getUint16(o + 4 + i * 2)); }
    else { var rc = v.getUint16(o + 2); for (i = 0; i < rc; i++) { var s = v.getUint16(o + 4 + i * 6), e = v.getUint16(o + 6 + i * 6); for (var g = s; g <= e; g++) out.push(g); } }
    return out;
  }
  function layoutLookups(T, tableTag, featPred) { /* 条件に合う機能が使うルックアップの {type, tables:[offset]} を返す */
    var t = T[tableTag]; if (!t) return [];
    var v = DV(t), fl = v.getUint16(6), ll = v.getUint16(8), nf = v.getUint16(fl), used = {}, res = [];
    for (var i = 0; i < nf; i++) {
      var tag = tagAt(t, fl + 2 + i * 6), fo = fl + v.getUint16(fl + 6 + i * 6);
      if (!featPred(tag)) continue;
      var nl = v.getUint16(fo + 2); for (var k = 0; k < nl; k++) { var li = v.getUint16(fo + 4 + k * 2); (used[li] = used[li] || {})[tag] = 1; }
    }
    Object.keys(used).forEach(function (li) {
      var lo = ll + v.getUint16(ll + 2 + li * 2), type = v.getUint16(lo), ns = v.getUint16(lo + 4), subs = [];
      for (var s = 0; s < ns; s++) {
        var so = lo + v.getUint16(lo + 6 + s * 2), ty = type;
        if ((tableTag === 'GPOS' && type === 9) || (tableTag === 'GSUB' && type === 7)) { ty = v.getUint16(so + 2); so = so + v.getUint32(so + 4); }
        subs.push({ type: ty, off: so });
      }
      res.push({ feats: Object.keys(used[li]), subs: subs });
    });
    return res;
  }

  function parseFont(buf) {
    return readTables(buf).then(function (r) {
      var T = r.tables, F = { T: T, flavor: r.flavor, container: r.container, warn: {} };
      ['head', 'hhea', 'maxp', 'hmtx', 'cmap'].forEach(function (t) { if (!T[t]) throw new Error('必須テーブル ' + t + ' がありません（フォントが壊れている可能性）'); });
      var head = DV(T.head), hh = DV(T.hhea), mp = DV(T.maxp);
      F.upm = head.getUint16(18); if (F.upm < 16 || F.upm > 16384) throw new Error('unitsPerEmが範囲外です（' + F.upm + '）');
      F.numGlyphs = mp.getUint16(4); F.names = nameStr(T);
      F.hhea = { asc: hh.getInt16(4), desc: hh.getInt16(6), gap: hh.getInt16(8) };
      var nh = hh.getUint16(34), hm = DV(T.hmtx);
      F.adv = function (g) { var i = Math.min(g, nh - 1); return hm.getUint16(i * 4); };
      F.lsbOf = function (g) { return g < nh ? hm.getInt16(g * 4 + 2) : hm.getInt16(nh * 4 + (g - nh) * 2); };
      F.os2 = null;
      if (T['OS/2']) { var o2 = DV(T['OS/2']), L = T['OS/2'].length; F.os2 = { ver: o2.getUint16(0), fsType: o2.getUint16(8), sel: o2.getUint16(62), tAsc: o2.getInt16(68), tDesc: o2.getInt16(70), tGap: o2.getInt16(72), wAsc: o2.getUint16(74), wDesc: o2.getUint16(76), xh: L >= 90 && o2.getUint16(0) >= 2 ? o2.getInt16(86) : 0, cap: L >= 90 && o2.getUint16(0) >= 2 ? o2.getInt16(88) : 0, weight: o2.getUint16(4) }; }
      F.cmap = parseCmap(T);
      F.isCFF = !!T['CFF '];
      if (F.isCFF) { F.cff = parseCFF(T['CFF ']); F.numGlyphs = Math.min(F.numGlyphs, F.cff.n); }
      else {
        if (!T.glyf || !T.loca) throw new Error('グリフの輪郭（glyf/loca または CFF）が見つかりません。ビットマップだけのフォントは読み込めません');
        var lf = head.getInt16(50), lo = DV(T.loca);
        F.loca = function (i) { return lf ? lo.getUint32(i * 4) : lo.getUint16(i * 2) * 2; };
      }
      F.contours = function (gid) {
        if (F.isCFF) return cffGlyph(F.cff, gid);
        var out = []; glyfPoints(F, gid, 0).forEach(function (p) { var c = ttContour(p); if (c) out.push(c); }); return out;
      };
      F.family = F.names[16] || F.names[1] || 'Imported';
      var handled = { head: 1, hhea: 1, hmtx: 1, maxp: 1, cmap: 1, name: 1, 'OS/2': 1, post: 1, glyf: 1, loca: 1, 'CFF ': 1, kern: 1, GPOS: 1, GSUB: 1 };
      F.skipped = Object.keys(T).filter(function (t) { return !handled[t]; });
      return F;
    });
  }

  /* カーニング・合字・置換 */
  function extractLayout(F, gidToCp, cpSet, newCp) {
    var T = F.T, res = { kerning: [], ligatures: [], substitutions: [], notes: [] }, seen = new Map();
    function addK(a, b, val) { var l = gidToCp.get(a), r = gidToCp.get(b); if (l === undefined || r === undefined || !cpSet.has(l) || !cpSet.has(r) || !val) return; var key = l * 0x200000 + r; if (seen.has(key)) return; seen.set(key, 1); res.kerning.push({ left: l, right: r, value: Math.round(val) }); }
    var CAP = 40000;
    try {
      var gp = layoutLookups(T, 'GPOS', function (t) { return t === 'kern'; });
      gp.forEach(function (L) {
        L.subs.forEach(function (S) {
          if (S.type !== 2 || res.kerning.length >= CAP) return;
          var v = DV(T.GPOS), o = S.off, fm = v.getUint16(o), cov = covList(v, o + v.getUint16(o + 2)), f1 = v.getUint16(o + 4), f2 = v.getUint16(o + 6), s2 = valueXAdv(f2, v, 0).size, i;
          var vs1 = 0; for (i = 0; i < 8; i++) if (f1 & (1 << i)) vs1 += 2;
          if (fm === 1) {
            var np = v.getUint16(o + 8);
            for (i = 0; i < np; i++) { var po = o + v.getUint16(o + 10 + i * 2), pc = v.getUint16(po), rec = 2 + vs1 + s2; for (var k = 0; k < pc; k++) { var q = po + 2 + k * rec; addK(cov[i], v.getUint16(q), valueXAdv(f1, v, q + 2).x); } }
          } else if (fm === 2) {
            var c1 = classOf(v, o + v.getUint16(o + 8)), c2 = classOf(v, o + v.getUint16(o + 10)), n1 = v.getUint16(o + 12), n2 = v.getUint16(o + 14), rs = vs1 + s2, byC2 = {};
            c2.forEach(function (c, g) { (byC2[c] = byC2[c] || []).push(g); });
            var byC1 = {}; cov.forEach(function (g) { var c = c1.get(g) || 0; (byC1[c] = byC1[c] || []).push(g); });
            for (var a = 0; a < n1; a++) for (var b = 0; b < n2; b++) {
              var val = valueXAdv(f1, v, o + 16 + (a * n2 + b) * rs).x; if (!val) continue;
              (byC1[a] || []).forEach(function (ga) { (byC2[b] || []).forEach(function (gb) { if (res.kerning.length < CAP) addK(ga, gb, val); }); });
            }
          }
        });
      });
    } catch (e) { res.notes.push('GPOSのカーニングを一部読み取れませんでした'); }
    if (!res.kerning.length && T.kern) {
      try {
        var kv = DV(T.kern), nt = kv.getUint16(2), ko = 4;
        for (var t = 0; t < nt; t++) { var len = kv.getUint16(ko + 2), cov2 = kv.getUint16(ko + 4); if ((cov2 >> 8) === 0 && (cov2 & 1)) { var np2 = kv.getUint16(ko + 6); for (var i2 = 0; i2 < np2; i2++) addK(kv.getUint16(ko + 14 + i2 * 6), kv.getUint16(ko + 16 + i2 * 6), kv.getInt16(ko + 18 + i2 * 6)); } ko += len; }
      } catch (e2) { res.notes.push('kernテーブルを一部読み取れませんでした'); }
    }
    /* GSUB */
    try {
      var lg = layoutLookups(T, 'GSUB', function (t) { return t === 'liga' || t === 'clig' || /^(ss\d\d|salt|calt|smcp|case|zero)$/.test(t); });
      var ud = 0, gv = T.GSUB && DV(T.GSUB);
      function cpOf(g) { var c = gidToCp.get(g); if (c !== undefined) return c; var n = newCp(g); return n; }
      lg.forEach(function (L) {
        L.subs.forEach(function (S) {
          var o = S.off, fm = gv.getUint16(o);
          if (S.type === 4 && fm === 1 && (L.feats.indexOf('liga') >= 0 || L.feats.indexOf('clig') >= 0)) {
            var cov = covList(gv, o + gv.getUint16(o + 2)), ns = gv.getUint16(o + 4);
            for (var i = 0; i < ns; i++) {
              var so = o + gv.getUint16(o + 6 + i * 2), nl = gv.getUint16(so), first = gidToCp.get(cov[i]);
              if (first === undefined) { ud += nl; continue; }
              for (var k = 0; k < nl; k++) {
                var lo = so + gv.getUint16(so + 2 + k * 2), lgid = gv.getUint16(lo), cc = gv.getUint16(lo + 2), seq = [first], ok = true;
                for (var m = 0; m < cc - 1; m++) { var c = gidToCp.get(gv.getUint16(lo + 4 + m * 2)); if (c === undefined) { ok = false; break; } seq.push(c); }
                if (!ok || seq.length < 2 || res.ligatures.length >= 3000) { ud++; continue; }
                var target = cpOf(lgid); if (target === null) { ud++; continue; }
                res.ligatures.push({ seq: seq, glyph: target });
              }
            }
          } else if (S.type === 1) {
            var cov2 = covList(gv, o + gv.getUint16(o + 2)), tag = L.feats.filter(function (t) { return /^(ss\d\d|salt|calt|smcp|case|zero)$/.test(t); })[0]; if (!tag) return;
            for (var i2 = 0; i2 < cov2.length && res.substitutions.length < 6000; i2++) {
              var to = fm === 1 ? (cov2[i2] + gv.getInt16(o + 4)) & 0xFFFF : gv.getUint16(o + 6 + i2 * 2), from = gidToCp.get(cov2[i2]);
              if (from === undefined) { ud++; continue; }
              var tc = cpOf(to); if (tc === null || tc === from) { ud++; continue; }
              res.substitutions.push({ from: from, to: tc, feature: tag });
            }
          }
        });
      });
      if (ud) res.notes.push('合字・置換のうち ' + ud + ' 件は、文字に対応しないグリフを含むなどの理由で取り込めませんでした');
    } catch (e3) { res.notes.push('GSUBの合字・置換を一部読み取れませんでした'); }
    return res;
  }

  /* ================= プロジェクト作成 ================= */
  function b64(u8) { var s = '', ch = 0x8000; for (var i = 0; i < u8.length; i += ch) s += String.fromCharCode.apply(null, u8.subarray(i, i + ch)); return btoa(s); }
  function unb64(s) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function bboxOf(contours) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    contours.forEach(function (c) { c.nodes.forEach(function (n) { [[n.x, n.y], [n.ix, n.iy], [n.ox, n.oy]].forEach(function (p) { if (p[0] === undefined) return; if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }); }); });
    return x0 > x1 ? null : { x0: x0, y0: y0, x1: x1, y1: y1 };
  }
  function rnd(c) { c.nodes.forEach(function (n) { ['x', 'y', 'ix', 'iy', 'ox', 'oy'].forEach(function (k) { if (n[k] !== undefined) n[k] = Math.round(n[k] * 100) / 100; }); }); return c; }

  /* ================= ドット化（ドット絵フォントをピクセルグリフとして取り込む） ================= */
  function flatten(contours) {
    return contours.map(function (c) {
      var N = c.nodes, n = N.length, pts = [];
      for (var i = 0; i < n; i++) {
        var a = N[i], b = N[(i + 1) % n]; pts.push([a.x, a.y]);
        if (a.ox !== undefined || b.ix !== undefined) {
          var x1 = a.ox !== undefined ? a.ox : a.x, y1 = a.oy !== undefined ? a.oy : a.y, x2 = b.ix !== undefined ? b.ix : b.x, y2 = b.iy !== undefined ? b.iy : b.y;
          for (var t = 1; t < 8; t++) { var u = t / 8, v = 1 - u; pts.push([v * v * v * a.x + 3 * v * v * u * x1 + 3 * v * u * u * x2 + u * u * u * b.x, v * v * v * a.y + 3 * v * v * u * y1 + 3 * v * u * u * y2 + u * u * u * b.y]); }
        }
      }
      return pts;
    });
  }
  /* 値の並びが格子（間隔 p）からどれだけずれているか。ph は -p/2〜p/2、r はそろい具合（0〜1） */
  function phaseOf(vals, p) {
    var s = 0, c = 0;
    for (var i = 0; i < vals.length; i++) { var a = vals[i] / p * 2 * Math.PI; s += Math.sin(a); c += Math.cos(a); }
    return vals.length ? { ph: Math.atan2(s, c) / (2 * Math.PI) * p, r: Math.sqrt(s * s + c * c) / vals.length } : { ph: 0, r: 0 };
  }
  function cornerCoords(contours, xs, ys) {
    contours.forEach(function (c) { c.nodes.forEach(function (n) { if (n.ix === undefined && n.ox === undefined) { xs.push(n.x); ys.push(n.y); } }); });
  }
  /* ずれを打ち消す移動量（ドット単位）。ちょうど半ドットのときは右・上へ寄せる（左端が欠けないように） */
  function shiftFor(q, p) { if (q.r < 0.7) return 0; var v = -q.ph / p; return v < -0.49 ? v + 1 : v; }
  /* off = {x, y, auto}（ドット単位。+x は右、+y は上へ文字を動かす）→ 移動量（units） */
  function dotShift(contours, p, off) {
    var x = off && off.x || 0, y = off && off.y || 0;
    if (off && off.auto) { var xs = [], ys = []; cornerCoords(contours, xs, ys); x += shiftFor(phaseOf(xs, p), p); y += shiftFor(phaseOf(ys, p), p); }
    return [x * p, y * p];
  }
  /* 輪郭 → {w,h,base,unit,rows}（1セルを3×3でサンプリングし、半分以上が内側ならドットにする）。大きすぎれば null */
  function rasterize(contours, adv, p, m, off) {
    var S = 3, sh = dotShift(contours, p, off), polys = flatten(contours), xmax = 0, clip = 0;
    if (sh[0] || sh[1]) polys = polys.map(function (pl) { return pl.map(function (q) { return [q[0] + sh[0], q[1] + sh[1]]; }); });
    polys.forEach(function (pl) { pl.forEach(function (q) { if (q[0] > xmax) xmax = q[0]; }); });
    var base = Math.ceil(m.ascender / p - 0.05), h = base + Math.ceil(-m.descender / p - 0.05), w = Math.max(1, Math.ceil(Math.max(adv, xmax) / p - 0.05));
    if (w > 128 || h > 128 || h < 1) return null;
    var cnt = new Uint8Array(w * h), sp = p / S, subW = w * S, need = Math.ceil(S * S / 2);
    for (var k = 0; k < h * S; k++) {
      var y = base * p - (k + 0.5) * sp, cr = [];
      polys.forEach(function (pl) {
        for (var i = 0, n = pl.length; i < n; i++) {
          var a = pl[i], b = pl[(i + 1) % n];
          if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) cr.push([a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0]), b[1] > a[1] ? 1 : -1]);
        }
      });
      cr.sort(function (u, v) { return u[0] - v[0]; });
      var wind = 0, row = (k / S) | 0;
      for (var i2 = 0; i2 < cr.length - 1; i2++) {
        wind += cr[i2][1]; if (!wind) continue;
        var j0 = Math.max(0, Math.ceil(cr[i2][0] / sp - 0.5)), j1 = Math.min(subW - 1, Math.ceil(cr[i2 + 1][0] / sp - 0.5) - 1);
        for (var j = j0; j <= j1; j++) cnt[row * w + ((j / S) | 0)]++;
      }
    }
    var rows = [];
    for (var r = 0; r < h; r++) { var s = ''; for (var c = 0; c < w; c++) s += cnt[r * w + c] >= need ? '1' : '0'; rows.push(s); }
    return { w: w, h: h, base: base, unit: Math.round(p * 1000) / 1000, rows: rows };
  }
  /* ドットの大きさを自動で見つける。{p, n, fit}（nは1emあたりのドット数、fitは輪郭の点が格子に乗っている割合） */
  function detectPitch(F) {
    var chars = 'AaBgMWあいうアイウ漢字口日月田国永', xs = [], ys = [];
    for (var i = 0; i < chars.length && xs.length < 1500; i++) {
      var g = F.cmap.get(chars.charCodeAt(i)); if (!g) continue;
      cornerCoords(F.contours(g), xs, ys);
    }
    if (xs.length < 4) return { p: F.upm / 16, n: 16, fit: 0, x: 0, y: 0 };
    var best = null, cands = [8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 26, 28, 30, 32, 40, 48, 64];
    for (var ci = 0; ci < cands.length; ci++) {
      var p = F.upm / cands[ci], qx = phaseOf(xs, p), qy = phaseOf(ys, p), ok = 0;
      [[xs, qx.ph], [ys, qy.ph]].forEach(function (a) {
        a[0].forEach(function (v) { var r = (v - a[1]) / p; if (Math.abs(r - Math.round(r)) < 0.03) ok++; });
      });
      var fit = ok / (xs.length + ys.length), res = { p: p, n: cands[ci], fit: fit, x: Math.round(shiftFor(qx, p) * 1000) / 1000 || 0, y: Math.round(shiftFor(qy, p) * 1000) / 1000 || 0 };
      if (fit >= 0.97) return res;
      if (!best || fit > best.fit) best = res;
    }
    return best;
  }
  function dotGlyph(g, F, gid, p, m, off) {
    var cn = F.contours(gid).map(rnd), d = cn.length ? rasterize(cn, F.adv(gid), p, m, off) : { w: Math.max(1, Math.ceil(F.adv(gid) / p)), h: 1, base: 1, unit: p, rows: ['0'] };
    if (!d) return false;
    if (!cn.length) { g.mode = null; g.data = null; g.outline = []; g.status = 'empty'; g.lsb = 0; g.rsb = 0; return true; }
    g.mode = 'pixel'; g.data = d; g.outline = FS.pixel.outline(d); g.status = d.rows.some(function (r) { return r.indexOf('1') >= 0; }) ? 'done' : 'empty';
    var bb = bboxOf(g.outline); if (bb) { g.lsb = Math.round(bb.x0); g.rsb = Math.round(g.advance - bb.x1); }
    return true;
  }

  function buildProject(F, o, progress) {
    var P = FS.store.newProject(o.name, o.author), m = P.metrics, os = F.os2;
    P.version = F.names[5] ? (/(\d+(\.\d+)?)/.exec(F.names[5]) || [0, '1.000'])[1] : '1.000';
    P.copyright = F.names[0] || ''; P.license = F.names[13] || F.names[14] || '';
    m.upm = F.upm;
    var useTypo = !!(os && (os.sel & 128));
    m.ascender = useTypo ? os.tAsc : F.hhea.asc; m.descender = useTypo ? os.tDesc : F.hhea.desc; m.lineGap = Math.max(0, useTypo ? os.tGap : F.hhea.gap);
    if (m.descender > 0) m.descender = -m.descender; if (m.ascender <= m.descender) { m.ascender = Math.round(F.upm * 0.8); m.descender = -Math.round(F.upm * 0.2); }
    m.xHeight = os && os.xh > 0 ? os.xh : 0; m.capHeight = os && os.cap > 0 ? os.cap : 0;
    function hOf(ch) { var g = F.cmap.get(ch.charCodeAt(0)); if (!g) return 0; var b = bboxOf(F.contours(g)); return b ? Math.round(b.y1) : 0; }
    if (!m.xHeight) m.xHeight = hOf('x') || Math.round(F.upm * 0.5); if (!m.capHeight) m.capHeight = hOf('H') || Math.round(F.upm * 0.7);
    P.metricsExt = { auto: false, useTypo: useTypo, hheaAscent: F.hhea.asc, hheaDescent: F.hhea.desc, hheaLineGap: F.hhea.gap };
    if (os) { P.metricsExt.typoAscent = os.tAsc; P.metricsExt.typoDescent = os.tDesc; P.metricsExt.typoLineGap = os.tGap; P.metricsExt.winAscent = os.wAsc; P.metricsExt.winDescent = os.wDesc; }
    var cps = o.cps, i = 0, dfo = FS.vector.dataFromOutline, skippedDot = 0;
    return new Promise(function (resolve) {
      function step() {
        var end = Math.min(cps.length, i + 250);
        for (; i < end; i++) {
          var cp = cps[i], gid = o.gidOf(cp), g = FS.store.makeGlyph(cp, m), cn = F.contours(gid).map(rnd);
          g.advance = F.adv(gid); g.status = 'done';
          if (o.dot) { if (!dotGlyph(g, F, gid, o.dot, m, o.dotOff)) skippedDot++; }
          else if (cn.length) {
            g.outline = cn; g.mode = 'vector'; g.data = dfo(cn);
            var bb = bboxOf(cn); if (bb) { g.lsb = Math.round(bb.x0); g.rsb = Math.round(g.advance - bb.x1); }
          } else { g.lsb = 0; g.rsb = 0; g.status = 'empty'; }
          g.origin = { src: 'font', gid: gid, advance: g.advance, lsb: F.lsbOf(gid) };
          P.glyphs[cp] = g;
        }
        progress(i, cps.length);
        if (i < cps.length) setTimeout(step, 0); else { P.dotSkipped = skippedDot; resolve(P); }
      }
      step();
    });
  }

  /* ================= 読み込み画面 ================= */
  function fsTypeText(t) {
    if (t === undefined) return '情報なし';
    var r = []; if (t & 2) r.push('埋め込み禁止（制限付きライセンス）'); if (t & 4) r.push('プレビューと印刷のみ'); if (t & 8) r.push('編集可能な埋め込み'); if (t & 0x100) r.push('サブセット化禁止'); if (t & 0x200) r.push('ビットマップのみ埋め込み可');
    return r.length ? r.join(' / ') : '制限なし（インストール可能）';
  }
  function overlay(text) {
    var d = document.getElementById('fiProg');
    if (!d) { d = document.createElement('div'); d.id = 'fiProg'; d.className = 'fiprog'; document.body.appendChild(d); }
    d.textContent = text; d.hidden = !text;
  }

  function pickFile(file) {
    if (!file) return;
    if (file.size > 80 * 1048576) { A.toast('ファイルが大きすぎます（80MBまで）', true); return; }
    overlay('フォントを解析しています…');
    var bytes;
    file.arrayBuffer().then(function (ab) { bytes = new Uint8Array(ab); return parseFont(bytes); }).then(function (F) {
      overlay(''); showImportDialog(F, bytes, file.name);
    }).catch(function (e) { overlay(''); A.dialog({ title: '読み込めませんでした', body: '<p>' + esc(e && e.message || e) + '</p>', ok: '閉じる', cancel: false }); });
  }

  function metricsOf(F) {
    var os = F.os2, useTypo = !!(os && (os.sel & 128)), a = useTypo ? os.tAsc : F.hhea.asc, d = useTypo ? os.tDesc : F.hhea.desc;
    if (d > 0) d = -d; if (a <= d) { a = Math.round(F.upm * 0.8); d = -Math.round(F.upm * 0.2); }
    return { ascender: a, descender: d };
  }
  function pvDefault(F) { var out = ''; 'Aaあア漢字口日'.split('').forEach(function (c) { if (out.length < 6 && F.cmap.has(c.charCodeAt(0))) out += c; }); return out || 'A'; }
  function wirePreview(F, pitch) {
    var d = document.getElementById('dlg'), f = d.querySelector('form') || d, cv = d.querySelector('#fiPv'), box = d.querySelector('#fiDotBox'), info = d.querySelector('#fiDotInfo');
    var m = metricsOf(F), pv = Array.from(d.querySelector('[name=pvt]').value).slice(0, 10);
    function readOff() {
      return { x: Number(d.querySelector('[name=dotX]').value) || 0, y: Number(d.querySelector('[name=dotY]').value) || 0, auto: d.querySelector('[name=dotAuto]').checked };
    }
    function draw() {
      var dot = d.querySelector('[name=mode]:checked').value === 'dot', p = Number(d.querySelector('[name=dotUnit]').value), x = cv.getContext('2d'), W = cv.width, H = cv.height;
      box.style.display = dot ? '' : 'none';
      x.clearRect(0, 0, W, H); var css = getComputedStyle(document.documentElement); x.fillStyle = css.getPropertyValue('--cell').trim() || '#f4f4f4'; x.fillRect(0, 0, W, H);
      var ink = css.getPropertyValue('--ink').trim() || '#111';
      var chars = Array.from(d.querySelector('[name=pvt]').value).slice(0, 10), cw = W / Math.max(chars.length, 1), em = m.ascender - m.descender, sc = Math.min((H - 16) / em, (cw - 8) / (F.upm * 1.1));
      if (dot && p >= 1) info.textContent = '1em ＝ 約 ' + Math.round(F.upm / p * 10) / 10 + ' ドット／グリッドの高さ ' + (Math.ceil(m.ascender / p) + Math.ceil(-m.descender / p)) + ' マス'; else info.textContent = '';
      chars.forEach(function (ch, i) {
        var gid = F.cmap.get(ch.codePointAt(0)), ox = i * cw + 6, oy = 8 + m.ascender * sc;
        if (!gid) { x.fillStyle = '#c33'; x.font = '12px sans-serif'; x.fillText('なし', ox, oy - 10); return; }
        var cn = F.contours(gid), adv = F.adv(gid);
        if (dot && p >= 1) {
          var off = readOff(), r = cn.length ? rasterize(cn, adv, p, m, off) : null;
          if (!r) { x.fillStyle = '#c33'; x.font = '11px sans-serif'; x.fillText('大きすぎ', ox, oy - 10); return; }
          x.fillStyle = ink;
          for (var yy = 0; yy < r.h; yy++) for (var xx = 0; xx < r.w; xx++) if (r.rows[yy].charCodeAt(xx) === 49) x.fillRect(ox + xx * p * sc, 8 + yy * p * sc, Math.max(1, p * sc - 0.5), Math.max(1, p * sc - 0.5));
          x.strokeStyle = 'rgba(128,128,128,.35)'; x.strokeRect(ox - 0.5, 8 - 0.5, r.w * p * sc, r.h * p * sc);
          if (p * sc >= 4) { // 格子の線と、位置を合わせた元の形（赤）を重ねて、ずれを目で確かめられるようにする
            x.beginPath();
            for (var gx = 1; gx < r.w; gx++) { x.moveTo(ox + gx * p * sc, 8); x.lineTo(ox + gx * p * sc, 8 + r.h * p * sc); }
            for (var gy = 1; gy < r.h; gy++) { x.moveTo(ox, 8 + gy * p * sc); x.lineTo(ox + r.w * p * sc, 8 + gy * p * sc); }
            x.lineWidth = 0.5; x.stroke(); x.lineWidth = 1;
          }
          var sh = dotShift(cn, p, off);
          x.strokeStyle = 'rgba(230,50,50,.85)'; x.beginPath();
          flatten(cn).forEach(function (pl) { pl.forEach(function (q, k) { x[k ? 'lineTo' : 'moveTo'](ox + (q[0] + sh[0]) * sc, 8 + (r.base * p - q[1] - sh[1]) * sc); }); x.closePath(); });
          x.stroke();
        } else { x.fillStyle = ink; FS.pixel.drawOutline(x, cn, ox, oy, sc); }
      });
    }
    d.addEventListener('input', function (e) { if (e.target.name === 'pvt' || /^dot(Unit|X|Y|Auto)$/.test(e.target.name) || e.target.name === 'mode') draw(); });
    d.addEventListener('change', function (e) { if (e.target.name === 'mode') draw(); });
    d.querySelectorAll('[data-nudge]').forEach(function (b) {
      b.addEventListener('click', function () {
        var a = b.dataset.nudge.split(','), el = d.querySelector('[name=' + a[0] + ']');
        el.value = Math.max(-1, Math.min(1, Math.round(((Number(el.value) || 0) + Number(a[1])) * 1000) / 1000)); draw();
      });
    });
    d.querySelector('[name=dotAuto]').addEventListener('change', function (e) {
      if (e.target.checked) { d.querySelector('[name=dotX]').value = 0; d.querySelector('[name=dotY]').value = 0; draw(); }
    });
    d.querySelector('#fiDetect').addEventListener('click', function () {
      var r = detectPitch(F); d.querySelector('[name=dotUnit]').value = Math.round(r.p * 1000) / 1000; d.querySelector('[name=dotX]').value = r.x; d.querySelector('[name=dotY]').value = r.y; draw();
      info.textContent += (r.fit >= 0.97 ? '　→ 格子にぴったり合いました（' + r.n + 'ドット/em）' : '　→ 格子に乗っていない輪郭が多く、ドット絵フォントではない可能性があります');
    });
    if (pitch.fit >= 0.99 && pitch.n <= 32) { d.querySelector('[name=mode][value=dot]').checked = true; A.toast('ドット絵のフォントのようです（' + pitch.n + 'ドット/em）。ドット取り込みを選びました', false); }
    draw();
  }

  function offField(name, label, v, minus, plus) {
    var btn = function (d, t) { return '<button type="button" data-nudge="' + name + ',' + d + '">' + t + '</button>'; };
    return '<div><label><span>' + label + '</span><input type="number" name="' + name + '" step="any" min="-1" max="1" value="' + v + '"></label>' + btn(-0.125, minus) + ' ' + btn(0.125, plus) + '</div>';
  }

  function showImportDialog(F, bytes, fname) {
    var cats = FS.Cats.list, counts = {}, total = F.cmap.size;
    F.cmap.forEach(function (g, cp) { var c = FS.Cats.of(cp); counts[c] = (counts[c] || 0) + 1; });
    var rows = cats.concat([{ id: 'other', name: 'その他のUnicode' }]).filter(function (c) { return counts[c.id]; });
    var notes = [];
    if (F.skipped.length) notes.push('次のテーブルは引き継ぎません: ' + F.skipped.join(', ') + '（ヒンティング・色・可変フォントの軸・縦書き情報などは失われます）');
    if (F.T.fvar) notes.push('可変フォントです。標準の1つの太さ（初期値）の形だけを読み込みます。');
    if (F.T.COLR || F.T.SVG || F.T.CBDT || F.T.sbix) notes.push('カラーグリフを含みます。単色の輪郭だけを読み込みます。');
    if (F.warn.pointMatch) notes.push('一部の合成グリフは位置合わせ方式のため、位置がずれる可能性があります。');
    var pitch = detectPitch(F);
    var fsT = F.os2 ? F.os2.fsType : undefined, lic = F.names[13] || '', url = F.names[14] || '';
    var body = '<div class="fidlg"><p><b>' + esc(F.family) + '</b>　' + esc(F.names[2] || '') + '<br><span class="help">' + esc(fname) + '（' + (F.isCFF ? 'OpenType/CFF' : 'TrueType') + '、' + F.container + '）／ ' + F.numGlyphs.toLocaleString() + 'グリフ ／ 文字コード ' + total.toLocaleString() + '字 ／ ' + F.upm + ' units/em</span></p>' +
      '<label><span>新しいプロジェクト名（元のフォントとは別の編集用プロジェクトになります）</span><input type="text" name="name" maxlength="60" value="' + esc(F.family + ' 改') + '"></label>' +
      '<label><span>作者名</span><input type="text" name="author" maxlength="60" value="' + esc(F.names[9] || '') + '"></label>' +
      '<fieldset><legend>取り込み方とプレビュー</legend>' +
      '<label class="inline"><input type="radio" name="mode" value="vec" checked> ベクター（滑らかな輪郭のまま）</label>' +
      '<label class="inline"><input type="radio" name="mode" value="dot"> ドット（ピクセルグリフとして取り込む。DotGothic16のようなドット絵フォント向け）</label>' +
      '<div id="fiDotBox" class="grid2"><label><span>1ドットの大きさ（units）</span><input type="number" name="dotUnit" step="any" min="1" value="' + (Math.round(pitch.p * 1000) / 1000) + '"></label><div><span class="help" id="fiDotInfo"></span><br><button type="button" id="fiDetect">自動で調べる</button></div>' +
      offField('dotX', '横の位置の調整（ドット。＋で右へ）', pitch.fit >= 0.97 ? pitch.x : 0, '← 左', '右 →') +
      offField('dotY', '縦の位置の調整（ドット。＋で上へ）', pitch.fit >= 0.97 ? pitch.y : 0, '↓ 下', '上 ↑') +
      '<label class="inline"><input type="checkbox" name="dotAuto"> 文字ごとのずれも自動で合わせる（文字によって中心が違うとき。上の調整は0に）</label></div>' +
      '<label><span>プレビューする文字（10文字まで）</span><input type="text" name="pvt" maxlength="10" value="' + esc(pvDefault(F)) + '"></label>' +
      '<canvas id="fiPv" width="560" height="170" aria-label="取り込み結果のプレビュー"></canvas></fieldset>' +
      '<fieldset><legend>取り込む文字</legend>' + rows.map(function (c) { return '<label class="inline"><input type="checkbox" name="c_' + c.id + '" checked> ' + esc(c.name) + '（' + counts[c.id].toLocaleString() + '字）</label>'; }).join('') + '</fieldset>' +
      '<label class="inline"><input type="checkbox" name="lay" checked> カーニング・合字・置換も取り込む</label>' +
      '<label class="inline"><input type="checkbox" name="keep" checked> 元のフォントのデータを保存する（「元のフォントと比較・復元」に使います。容量が増えます）</label>' +
      '<fieldset><legend>ライセンスの確認</legend><p class="help">埋め込み設定: ' + esc(fsTypeText(fsT)) + '<br>著作権: ' + esc(F.names[0] || '（記載なし）') + '<br>ライセンス: ' + esc(lic || '（記載なし）') + (url ? '<br>URL: ' + esc(url) : '') + '</p>' +
      ((fsT & 2) ? '<p class="fiwarn">このフォントは埋め込み・改変が禁止されている設定です。許可を得ている場合のみ続けてください。</p>' : '') +
      '<label class="inline"><input type="checkbox" name="lic"> このフォントのライセンスで、改変と再配布（または私的な利用）が許されていることを確認しました</label></fieldset>' +
      (notes.length ? '<div class="fiwarn">' + notes.map(esc).join('<br>') + '</div>' : '') + '</div>';
    var dlgP = A.dialog({
      title: '既存フォントを読み込む', ok: '読み込んで編集を始める', body: body,
      collect: function (f) {
        var name = f.name.value.trim(); if (!name) return { error: 'プロジェクト名を入力してください' };
        if (!f.lic.checked) return { error: 'ライセンスの確認にチェックを入れてください' };
        var cps = []; F.cmap.forEach(function (g, cp) { if (!FS.validCp(cp)) return; var c = FS.Cats.of(cp); var el = f['c_' + c]; if (el && el.checked) cps.push(cp); });
        if (!cps.length) return { error: '取り込む文字を1つ以上選んでください' };
        if (cps.length > 20000) return { error: '一度に取り込めるのは20000字までです（現在 ' + cps.length.toLocaleString() + '字）。文字の種類を減らしてください' };
        var dot = f.mode.value === 'dot' ? Number(f.dotUnit.value) : 0;
        if (f.mode.value === 'dot') {
          if (!(dot >= 1)) return { error: '1ドットの大きさを入力してください' };
          var mm = metricsOf(F); if (Math.ceil(mm.ascender / dot) + Math.ceil(-mm.descender / dot) > 128) return { error: 'ドットが小さすぎます（グリッドの高さが128を超えます）。1ドットの大きさを大きくしてください' };
        }
        var clamp = function (v) { return Math.max(-1, Math.min(1, Number(v) || 0)); };
        var auto = f.dotAuto.checked, dotOff = { x: clamp(f.dotX.value), y: clamp(f.dotY.value), auto: auto };
        return { name: name, author: f.author.value.trim(), cps: cps.sort(function (a, b) { return a - b; }), lay: f.lay.checked, keep: f.keep.checked, dot: dot, dotOff: dotOff };
      }
    });
    wirePreview(F, pitch);
    dlgP.then(function (v) { if (v) doImport(F, bytes, fname, v); });
  }

  function doImport(F, bytes, fname, v) {
    var gidToCp = new Map(), cpSet = new Set(v.cps);
    F.cmap.forEach(function (g, cp) { if (!gidToCp.has(g) || cp < gidToCp.get(g)) gidToCp.set(g, cp); });
    var extra = new Map(), pua = 0xE000, extraList = [];
    function newCp(gid) {
      if (extra.has(gid)) return extra.get(gid);
      if (extraList.length >= 600) return null;
      while (F.cmap.has(pua) || cpSet.has(pua)) pua++;
      if (pua > 0xF8FF) return null;
      extra.set(gid, pua); extraList.push([pua, gid]); return pua++;
    }
    var lay = v.lay ? extractLayout(F, gidToCp, cpSet, newCp) : { kerning: [], ligatures: [], substitutions: [], notes: [] };
    var gidMap = new Map(); F.cmap.forEach(function (g, cp) { gidMap.set(cp, g); });
    extraList.forEach(function (e) { gidMap.set(e[0], e[1]); });
    var cps = v.cps.concat(extraList.map(function (e) { return e[0]; }));
    overlay('グリフを読み込んでいます… 0%');
    buildProject(F, { name: v.name, author: v.author, cps: cps, dot: v.dot, dotOff: v.dotOff, gidOf: function (cp) { return gidMap.get(cp); } }, function (i, n) { overlay('グリフを読み込んでいます… ' + Math.round(i * 100 / n) + '%（' + i.toLocaleString() + '/' + n.toLocaleString() + '）'); }).then(function (P) {
      P.kerning = lay.kerning; P.ligatures = lay.ligatures; P.substitutions = lay.substitutions;
      if (v.keep) P.sourceFont = { name: fname, size: bytes.length, family: F.family, b64: b64(bytes) };
      if (v.keep && v.dot) { P.sourceFont.dot = v.dot; P.sourceFont.dotOff = v.dotOff; }
      if (P.dotSkipped) A.toast('大きすぎてドット化できなかったグリフが ' + P.dotSkipped + '個あります（空になります）', true);
      delete P.dotSkipped;
      overlay('保存しています…');
      return A.adopt(P).then(function () {
        overlay('');
        A.toast('「' + P.name + '」として ' + cps.length.toLocaleString() + '字を読み込みました（カーニング ' + P.kerning.length + '組・合字 ' + P.ligatures.length + '件）');
        if (lay.notes.length) A.toast(lay.notes.join(' / '), true);
        if (extraList.length) A.toast('文字に対応しない合字用グリフ ' + extraList.length + '個を、私用領域（U+E000〜）に登録しました');
      });
    }).catch(function (e) { overlay(''); A.toast('読み込みに失敗しました: ' + (e && e.message || e), true); });
  }

  /* ================= 元のフォントとの比較・復元 ================= */
  var srcCache = { id: null, F: null };
  function original(P) {
    if (!P.sourceFont) return Promise.reject(new Error('このプロジェクトには元のフォントのデータがありません'));
    var key = P.id + ':' + P.sourceFont.size;
    if (srcCache.id === key) return Promise.resolve(srcCache.F);
    return parseFont(unb64(P.sourceFont.b64)).then(function (F) { srcCache = { id: key, F: F }; return F; });
  }
  function sig(contours) { return JSON.stringify((contours || []).map(function (c) { return c.nodes.map(function (n) { return [n.x, n.y, n.ix, n.iy, n.ox, n.oy].map(function (v) { return v === undefined ? '' : Math.round(v * 10) / 10; }).join(','); }).join(';'); })); }
  function compare(P, F) {
    var changed = [], same = 0, added = [];
    Object.keys(P.glyphs).forEach(function (k) {
      var g = P.glyphs[k], cp = +k;
      if (!g.origin || g.origin.src !== 'font') { if (g.outline && g.outline.length) added.push(cp); return; }
      var oc = F.contours(g.origin.gid).map(rnd), dotp = P.sourceFont && P.sourceFont.dot, diff;
      if (dotp) { var od = oc.length ? rasterize(oc, g.origin.advance, dotp, P.metrics, P.sourceFont.dotOff) : null; diff = g.advance !== g.origin.advance || (od ? (g.mode !== 'pixel' || !g.data || JSON.stringify(od.rows) !== JSON.stringify(g.data.rows) || g.data.cols) : !!(g.outline && g.outline.length)); }
      else diff = g.advance !== g.origin.advance || sig(oc) !== sig(g.outline);
      if (diff) changed.push(cp); else same++;
    });
    return { changed: changed, same: same, added: added };
  }
  function revertGlyph(P, F, cp) {
    var g = P.glyphs[cp]; if (!g || !g.origin) return false;
    if (P.sourceFont && P.sourceFont.dot) { g.advance = g.origin.advance; return dotGlyph(g, F, g.origin.gid, P.sourceFont.dot, P.metrics, P.sourceFont.dotOff); }
    var oc = F.contours(g.origin.gid).map(rnd);
    g.outline = oc; g.advance = g.origin.advance;
    if (oc.length) { g.mode = 'vector'; g.data = FS.vector.dataFromOutline(oc); var bb = bboxOf(oc); if (bb) { g.lsb = Math.round(bb.x0); g.rsb = Math.round(g.advance - bb.x1); } g.status = 'done'; }
    else { g.mode = null; g.data = null; g.status = 'empty'; g.lsb = 0; g.rsb = 0; }
    return true;
  }
  function showCompare() {
    var P = A.project(); if (!P) return;
    if (!P.sourceFont) { A.dialog({ title: '元のフォントと比較', body: '<p>このプロジェクトには元のフォントのデータが保存されていません。既存フォントを読み込むときに「元のフォントのデータを保存する」を選ぶと使えます。</p>', ok: '閉じる', cancel: false }); return; }
    overlay('元のフォントと比べています…');
    original(P).then(function (F) {
      var r = compare(P, F); overlay('');
      var list = r.changed.slice(0, 300).map(function (cp) { return '<span class="chip" title="U+' + FS.hex(cp) + '">' + esc(String.fromCodePoint(cp)) + '</span>'; }).join('');
      var sel = A.selected().filter(function (cp) { return r.changed.indexOf(cp) >= 0; });
      A.dialog({
        title: '元のフォントと比較（' + esc(P.sourceFont.family || P.sourceFont.name) + '）', ok: '閉じる', cancel: false,
        body: '<p>変更したグリフ: <b>' + r.changed.length.toLocaleString() + '</b>字／変更なし: ' + r.same.toLocaleString() + '字／新しく作ったグリフ: ' + r.added.length.toLocaleString() + '字</p>' +
          (list ? '<div class="chips">' + list + (r.changed.length > 300 ? ' …' : '') + '</div>' : '<p class="help">変更されたグリフはありません。</p>') +
          '<div class="row"><button type="button" id="fiRevSel"' + (sel.length ? '' : ' disabled') + '>選択中の変更済みグリフを元に戻す（' + sel.length + '字）</button><button type="button" id="fiRevAll"' + (r.changed.length ? '' : ' disabled') + '>変更したグリフをすべて元に戻す</button></div>' +
          '<p class="help">元に戻すと、そのグリフの形と文字幅が読み込んだときの状態に戻ります（元に戻せません）。</p>'
      });
      var d = document.getElementById('dlg');
      function doRev(cps) {
        if (!cps.length) return;
        A.ask('元に戻す', cps.length.toLocaleString() + '字を、読み込んだときの形に戻します。続けますか？', '元に戻す', true).then(function (ok) {
          if (!ok) return; cps.forEach(function (cp) { revertGlyph(P, F, cp); A.glyphChanged(cp); }); A.reload(); A.markDirty(); A.toast(cps.length + '字を元に戻しました');
        });
      }
      d.querySelector('#fiRevSel').onclick = function () { d.close(); setTimeout(function () { doRev(sel); }, 60); };
      d.querySelector('#fiRevAll').onclick = function () { d.close(); setTimeout(function () { doRev(r.changed); }, 60); };
    }).catch(function (e) { overlay(''); A.toast('比較できませんでした: ' + (e && e.message || e), true); });
  }

  /* ================= 一括変形 ================= */
  /* 取っ手のない点は ix などが null か undefined。どちらも「取っ手なし」として扱う */
  function mapNodes(nodes, f) { nodes.forEach(function (n) { var p = f(n.x, n.y); n.x = p[0]; n.y = p[1]; if (n.ix != null) { p = f(n.ix, n.iy); n.ix = p[0]; n.iy = p[1]; } if (n.ox != null) { p = f(n.ox, n.oy); n.ox = p[0]; n.oy = p[1]; } }); }

  /* ---- 太さの変更（輪郭を平行にずらす） ---- */
  function sub2(a, b) { return [a[0] - b[0], a[1] - b[1]]; }
  function len2(v) { return Math.hypot(v[0], v[1]); }
  function unit2(v) { var l = len2(v) || 1; return [v[0] / l, v[1] / l]; }
  function meet(a, u, b, v) { // 点a・向きu の直線と、点b・向きv の直線の交点（平行なら null）
    var c = u[0] * v[1] - u[1] * v[0]; if (Math.abs(c) < 1e-6) return null;
    var t = ((b[0] - a[0]) * v[1] - (b[1] - a[1]) * v[0]) / c; return [a[0] + u[0] * t, a[1] + u[1] * t];
  }
  function segsOf(c) {
    var N = c.nodes, n = N.length, out = [];
    function split(p, depth) {
      var legs = [sub2(p[1], p[0]), sub2(p[2], p[1]), sub2(p[3], p[2])].filter(function (v) { return len2(v) > 0.01; });
      if (!legs.length) return;
      var bend = 0; for (var i = 1; i < legs.length; i++) { var a = unit2(legs[i - 1]), b = unit2(legs[i]); bend += Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1]))); }
      if (bend <= 0.6 || depth >= 4) { out.push(p); return; }
      function mid(a, b) { return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
      var q = mid(p[0], p[1]), m = mid(p[1], p[2]), r = mid(p[2], p[3]), q2 = mid(q, m), r2 = mid(m, r), s = mid(q2, r2);
      split([p[0], q, q2, s], depth + 1); split([s, r2, r, p[3]], depth + 1);
    }
    for (var i = 0; i < n; i++) {
      var a = N[i], b = N[(i + 1) % n], p0 = [a.x, a.y], p3 = [b.x, b.y];
      if (a.ox == null && b.ix == null) { if (len2(sub2(p3, p0)) > 0.01) out.push([p0, p3]); }
      else split([p0, a.ox == null ? p0 : [a.ox, a.oy], b.ix == null ? p3 : [b.ix, b.iy], p3], 0);
    }
    return out;
  }
  function tangent(s, end) { // 線分の始点/終点での進行方向
    var k = s.length - 1;
    for (var i = 1; i <= k; i++) { var v = end ? sub2(s[k], s[k - i]) : sub2(s[i], s[0]); if (len2(v) > 0.01) return unit2(v); }
    return [1, 0];
  }
  function shiftSeg(s, d, side) {
    function off(p, t) { return [p[0] - t[1] * side * d, p[1] + t[0] * side * d]; }
    var t0 = tangent(s, false), t1 = tangent(s, true);
    if (s.length === 2) return [off(s[0], t0), off(s[1], t0)];
    var mv = sub2(s[2], s[1]), tm = len2(mv) > 0.01 ? unit2(mv) : unit2([t0[0] + t1[0], t0[1] + t1[1]]);
    var a = off(s[0], t0), b = off(s[3], t1), m1 = off(s[1], tm), m2 = off(s[2], tm);
    function handle(anchor, orig, origAnchor, t, mid) {
      if (len2(sub2(orig, origAnchor)) <= 0.01) return anchor.slice();
      var x = meet(anchor, t, mid, tm);
      return x && len2(sub2(x, off(orig, t))) <= Math.abs(d) * 2 ? x : off(orig, t);
    }
    return [a, handle(a, s[1], s[0], t0, m1), handle(b, s[2], s[3], t1, m2), b];
  }
  function polyArea(pts) { var a = 0; for (var i = 0, n = pts.length; i < n; i++) { var p = pts[i], q = pts[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
  function segArea(segs) {
    var pts = [];
    segs.forEach(function (s) {
      pts.push(s[0]); if (s.length === 4) for (var k = 1; k < 8; k++) { var u = k / 8, v = 1 - u; pts.push([0, 1].map(function (j) { return v * v * v * s[0][j] + 3 * v * v * u * s[1][j] + 3 * v * u * u * s[2][j] + u * u * u * s[3][j]; })); }
      if (s.length) pts.push(s[s.length - 1]);
    });
    return polyArea(pts);
  }
  /* 1つの輪郭をずらす。つぶれて消える場合は null */
  function offsetContour(c, d, side) {
    var src = segsOf(c); if (src.length < 2) return null;
    var list = src.map(function (s) { return { src: s, t0: tangent(s, false), t1: tangent(s, true) }; });
    var segs;
    for (var guard = 0; guard <= src.length; guard++) {
      if (list.length < 2) return null;
      segs = list.map(function (e) { return shiftSeg(e.src, d, side); });
      for (var i = 0; i < segs.length; i++) { // 隣どうしをつなぐ
        var j = (i + 1) % segs.length, A1 = segs[i], B = segs[j], a = A1[A1.length - 1], b = B[0];
        if (len2(sub2(a, b)) < 0.01) { B[0] = a.slice(); continue; }
        var x = meet(a, list[i].t1, b, list[j].t0), v = list[j].src[0];
        if (!x || len2(sub2(x, v)) > Math.abs(d) * 4) {
          var straight = list[i].t1[0] * list[j].t0[0] + list[i].t1[1] * list[j].t0[1] > 0.99;
          if (straight) x = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; else { segs[i].bevel = [a, b]; continue; } // とがりすぎる角は面取り
        }
        if (A1.length === 4) { A1[2] = [A1[2][0] + x[0] - a[0], A1[2][1] + x[1] - a[1]]; A1[3] = x.slice(); } else A1[1] = x.slice();
        if (B.length === 4) B[1] = [B[1][0] + x[0] - b[0], B[1][1] + x[1] - b[1]];
        B[0] = x.slice();
      }
      // 細くしすぎて向きが裏返った線は取り除いて、つなぎ直す
      var worst = -1, wv = 0;
      segs.forEach(function (s, k) {
        var o = list[k].src, u = sub2(s[s.length - 1], s[0]), w = sub2(o[o.length - 1], o[0]), dot = (u[0] * w[0] + u[1] * w[1]) / (len2(w) || 1);
        if (dot < wv - 0.01) { wv = dot; worst = k; }
      });
      if (worst < 0) break;
      list.splice(worst, 1);
    }
    var all = [];
    segs.forEach(function (s) { all.push(s); if (s.bevel) all.push(s.bevel); });
    var before = segArea(src), after = segArea(all);
    if (all.length < 2 || before * after <= 0 || Math.abs(after) < 1) return null;
    function r(v) { return Math.round(v * 100) / 100; }
    var nodes = all.map(function (s) { return { x: r(s[0][0]), y: r(s[0][1]), ix: null, iy: null, ox: null, oy: null, t: 'c' }; });
    all.forEach(function (s, k) {
      if (s.length !== 4) return;
      var p = nodes[k], q = nodes[(k + 1) % nodes.length];
      p.ox = r(s[1][0]); p.oy = r(s[1][1]); q.ix = r(s[2][0]); q.iy = r(s[2][1]);
    });
    return nodes;
  }
  /* 塗りの輪郭の組を太らせる（d<0 で細く）。向きは一番大きい輪郭（外側）から判断するので、TrueType・OpenType のどちらでも同じ。
     戻り値: 各輪郭の新しい点の配列（消える穴は null）。外側の形が消えてしまうときは全体を null */
  function emboldenSet(contours, d) {
    var areas = contours.map(function (c) { return segArea(segsOf(c)); }), big = 0;
    areas.forEach(function (a) { if (Math.abs(a) > Math.abs(big)) big = a; });
    var side = big < 0 ? 1 : -1, lost = false;
    var out = contours.map(function (c, i) {
      if (c.nodes.length < 3 && Math.abs(areas[i]) < 1) return c.nodes;
      var nodes = offsetContour(c, d, side);
      if (!nodes && areas[i] * big > 0) lost = true;
      return nodes;
    });
    if (lost) return null;
    if (d < 0) { // 細くして、内側の穴が外側の輪郭を突き抜ける（線の太さがなくなる）場合
      var pts = function (n) { return n.map(function (p) { return [p.x, p.y]; }); };
      var through = contours.some(function (c, i) {
        if (areas[i] * big >= 0 || !out[i]) return false;
        return contours.some(function (o, k) {
          if (areas[k] * big <= 0 || !out[k] || !inside(pts(o.nodes), c.nodes[0].x, c.nodes[0].y)) return false;
          var outer = pts(out[k]);
          return out[i].some(function (p) { return !inside(outer, p.x, p.y); });
        });
      });
      if (through) return null;
    }
    return out;
  }
  function inside(pts, x, y) {
    var w = false;
    for (var i = 0, j = pts.length - 1; i < pts.length; j = i++)
      if ((pts[i][1] > y) !== (pts[j][1] > y) && x < (pts[j][0] - pts[i][0]) * (y - pts[i][1]) / (pts[j][1] - pts[i][1]) + pts[i][0]) w = !w;
    return w;
  }
  /* グリフ1字の太さを変える。レイヤー・色は残す。細くしすぎて形が消える場合は false（グリフは変えない） */
  function emboldenGlyph(g, d) {
    var data = g.data && g.data.layers ? FS.store.clone(g.data) : null, ok = true;
    if (!data) {
      var res = emboldenSet(g.outline, d); if (!res) return false;
      g.outline = res.filter(Boolean).map(function (n) { return { closed: true, nodes: n }; });
      g.data = FS.vector.dataFromOutline(g.outline); g.mode = 'vector'; return true;
    }
    data.layers.forEach(function (L) {
      var fills = [], drop = [];
      L.paths.forEach(function (p) {
        if (p.stroke > 0) { p.stroke = Math.round((p.stroke + 2 * d) * 100) / 100; if (p.stroke <= 0) ok = false; } // 線は線幅を変える
        else if (p.fill && p.nodes.length >= 3) fills.push(p);
      });
      if (!fills.length) return;
      // 書き出しと同じ向き（穴は逆回り）にそろえてから、ずらす
      var set = fills.map(function (p) { return FS.vector.outline({ layers: [{ visible: true, paths: [{ nodes: p.nodes, closed: true, fill: true, hole: p.hole, stroke: 0 }] }] })[0]; });
      var res = emboldenSet(set, d); if (!res) { ok = false; return; }
      fills.forEach(function (p, i) { if (res[i]) p.nodes = res[i]; else drop.push(p); });
      L.paths = L.paths.filter(function (p) { return drop.indexOf(p) < 0; });
    });
    if (!ok) return false;
    g.data = data; g.outline = FS.vector.outline(data); g.mode = 'vector'; return true;
  }
  function showBulk() {
    var P = A.project(); if (!P) return;
    var sel = A.selected().filter(function (cp) { return P.glyphs[cp] && P.glyphs[cp].outline && P.glyphs[cp].outline.length; });
    var all = Object.keys(P.glyphs).filter(function (k) { var g = P.glyphs[k]; return g.outline && g.outline.length; }).length;
    A.dialog({
      title: '一括変形', ok: '変形する',
      body: '<div class="fidlg"><label><span>対象</span><select name="scope"><option value="sel"' + (sel.length ? ' selected' : '') + '>選択中のグリフ（' + sel.length + '字）</option><option value="all"' + (sel.length ? '' : ' selected') + '>描画のあるすべてのグリフ（' + all.toLocaleString() + '字）</option></select></label>' +
        '<div class="grid2"><label><span>横の拡大縮小（%）</span><input type="number" name="sx" value="100" step="1" min="10" max="400"></label><label><span>縦の拡大縮小（%、ベースライン基準）</span><input type="number" name="sy" value="100" step="1" min="10" max="400"></label>' +
        '<label><span>傾斜（度、右に倒す＋）</span><input type="number" name="sl" value="0" step="1" min="-45" max="45"></label><label><span>太さを変える（units。＋で太く、−で細く）</span><input type="number" name="em" value="0" step="1"></label>' +
        '<label><span>横にずらす（units）</span><input type="number" name="dx" value="0" step="1"></label><label><span>縦にずらす（units）</span><input type="number" name="dy" value="0" step="1"></label>' +
        '<label><span>文字幅に加える値（units）</span><input type="number" name="adv" value="0" step="1"></label></div>' +
        '<label class="inline"><input type="checkbox" name="advs" checked> 横の拡大縮小に合わせて文字幅も変える</label>' +
        '<p class="help">太さの変更は輪郭を平行にずらします。大きく変えると、細いすき間や細かい部分がつぶれることがあります。細くすると形が消える字は、変えずに残します。ピクセル・手書き画像で作ったグリフは変形されません。実行後は「元のフォントと比較」で元に戻せます（読み込んだグリフのみ）。</p></div>',
      collect: function (f) {
        var o = { scope: f.scope.value, sx: +f.sx.value / 100, sy: +f.sy.value / 100, sl: +f.sl.value, em: +f.em.value, dx: +f.dx.value, dy: +f.dy.value, adv: +f.adv.value, advs: f.advs.checked };
        for (var k in o) if (k !== 'scope' && k !== 'advs' && !isFinite(o[k])) return { error: '数値を入力してください' };
        if (o.sx < 0.1 || o.sy < 0.1) return { error: '拡大縮小は10%以上にしてください' };
        if (o.sx === 1 && o.sy === 1 && !o.sl && !o.em && !o.dx && !o.dy && !o.adv) return { error: '変更する値を入力してください' };
        return o;
      }
    }).then(function (o) { if (o) applyBulk(P, o); });
  }
  function applyBulk(P, o) {
    var cps = (o.scope === 'sel' ? A.selected() : Object.keys(P.glyphs).map(Number)).filter(function (cp) { var g = P.glyphs[cp]; return g && g.outline && g.outline.length; });
    if (!cps.length) { A.toast('対象のグリフがありません', true); return; }
    var skip = 0, done = 0, thin = 0, t = Math.tan(o.sl * Math.PI / 180);
    function f(x, y) { return [x * o.sx + y * o.sy * t + o.dx, y * o.sy + o.dy]; }
    cps.forEach(function (cp) {
      var g = P.glyphs[cp];
      if (g.mode === 'pixel' || g.mode === 'image') { skip++; return; }
      var before = FS.store.clone({ data: g.data, outline: g.outline, mode: g.mode });
      mapNodes([].concat.apply([], g.outline.map(function (c) { return c.nodes; })), f);
      if (g.data && g.data.layers) g.data.layers.forEach(function (L) { L.paths.forEach(function (p) { mapNodes(p.nodes, f); if (p.stroke > 0) p.stroke = p.stroke * (o.sx + o.sy) / 2; }); });
      if (o.em && !emboldenGlyph(g, o.em)) { g.data = before.data; g.outline = before.outline; g.mode = before.mode; thin++; return; } // 消えてしまう字は何も変えない
      var adv = o.advs ? Math.round(g.advance * o.sx) : g.advance; g.advance = Math.max(0, adv + o.adv);
      var bb = bboxOf(g.outline); if (bb) { g.lsb = Math.round(bb.x0); g.rsb = Math.round(g.advance - bb.x1); }
      if (g.status === 'empty') g.status = 'wip';
      A.glyphChanged(cp); done++;
    });
    A.reload(); A.markDirty();
    A.toast(done.toLocaleString() + '字を変形しました' + (skip ? '（ピクセル・画像のグリフ ' + skip + '字は対象外）' : '') + (thin ? '。細くすると形が消える ' + thin + '字は変えていません' : ''), !done);
  }

  function init(app) {
    A = app;
    var home = document.querySelector('#v-home .home-head .row');
    if (home && !document.getElementById('hFont')) {
      var b = document.createElement('button'); b.id = 'hFont'; b.textContent = '既存フォントを読み込む'; b.title = 'TTF / OTF / WOFFを読み込んで、編集用のプロジェクトにします';
      var inp = document.createElement('input'); inp.type = 'file'; inp.id = 'fileFont'; inp.accept = '.ttf,.otf,.woff,.ttc,font/ttf,font/otf,font/woff'; inp.hidden = true;
      home.appendChild(b); home.appendChild(inp);
      b.addEventListener('click', function () { inp.click(); });
      inp.addEventListener('change', function () { var f = inp.files && inp.files[0]; inp.value = ''; pickFile(f); });
    }
    var gbar = document.querySelector('#v-glyphs .gbar');
    if (gbar && !document.getElementById('gBulk')) {
      var b1 = document.createElement('button'); b1.id = 'gBulk'; b1.textContent = '一括変形…'; b1.title = '拡大縮小・傾斜・太さ・移動・文字幅をまとめて変更';
      var b2 = document.createElement('button'); b2.id = 'gCompare'; b2.textContent = '元のフォントと比較…'; b2.title = '読み込んだフォントとの違いを見て、元に戻す';
      gbar.appendChild(b1); gbar.appendChild(b2);
      b1.addEventListener('click', showBulk); b2.addEventListener('click', showCompare);
    }
  }
  FS.FontImport = { init: init, parse: parseFont, original: original, compare: compare, revertGlyph: revertGlyph };
})();

/* ============================================================
 * ===== ファイル: color-emoji.js (元 fontstudio-color-emoji.js) =====
 * ============================================================ */
;/* Font Studio — color-emoji.js : カラー絵文字の画面（パレット・絵文字の追加・一覧・画像から色付きグリフを作る） */
(function () {
  'use strict';
  var FS = window.FS = window.FS || {};
  var A = null, root = null, built = false, esc = function (s) { return FS.esc(s); };
  var ST = { img: null, name: '', result: null, timer: 0, filter: 'all' };
  var DEFP = ['#000000', '#ffffff', '#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#8e24aa', '#6d4c41', '#fbc02d'];

  function P() { return A.project(); }
  function $(s) { return root.querySelector(s); }
  function palette() { var p = P(); p.settings = p.settings || {}; if (!Array.isArray(p.settings.palette)) p.settings.palette = DEFP.slice(); return p.settings.palette; }
  function side() { var m = P().metrics; return Math.max(1, m.ascender - m.descender); }

  /* ---------- 画面 ---------- */
  function build() {
    root = document.getElementById('v-emoji');
    root.innerHTML = '<div class="exwrap"><div class="exmain">' +
      '<h2>カラー絵文字</h2>' +
      '<p class="help">色付きの絵文字（カラーグリフ）を作ります。ベクターエディターで、レイヤーごとに色を付けるか、画像から自動で色分けして作れます。書き出しでCOLR/CPAL（Chrome・Edge・Firefox・Android・Windows）とSVG（Safari・Firefox）の両方に対応したフォントになります。</p>' +
      '<h3>① パレット</h3><div id="ceSwatches" class="ceswatches"></div>' +
      '<div class="row"><input type="color" id="ceNewColor" value="#e53935" aria-label="追加する色"><button id="ceAddColor">この色をパレットに追加</button><button id="ceResetPal">初期の色に戻す</button></div>' +
      '<p class="help">パレットの色の見本です。色のコードをクリックでコピーできます。画像から作るときは「パレットの色だけを使う」で色を揃えられます。</p>' +
      '<h3>② 絵文字を追加</h3>' +
      '<textarea id="ceInput" rows="2" placeholder="追加したい絵文字を貼り付け（例: 😀🐱🍎）" aria-label="追加する絵文字"></textarea>' +
      '<div class="row"><button id="ceAdd" class="primary">この絵文字を追加</button><button id="ceAddAll">絵文字カテゴリーをまとめて追加</button></div>' +
      '<p class="help">追加した絵文字の文字幅は、正方形（高さと同じ）になります。</p>' +
      '<h3>③ 画像から色付きグリフを作る</h3>' +
      '<div class="row"><input type="file" id="ceFile" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,.svg"><label class="inline"><span>対象の文字</span><input type="text" id="ceTarget" maxlength="8" size="4" placeholder="😀"></label></div>' +
      '<div class="grid2" id="ceOpts">' +
      '<label><span>色の数（2〜16）</span><input type="number" id="ceK" min="2" max="16" value="6"></label>' +
      '<label><span>輪郭のなめらかさ</span><input type="range" id="ceSmooth" min="2" max="30" value="10"></label>' +
      '<label><span>小さなゴミを除く</span><input type="range" id="ceSpeck" min="0" max="60" value="8"></label>' +
      '<label><span>背景の消し方</span><select id="ceBg"><option value="auto">自動（透明、または四隅と同じ色を消す）</option><option value="none">消さない</option></select></label>' +
      '<label class="inline"><input type="checkbox" id="cePal"> パレットの色だけを使う</label></div>' +
      '<div class="cepair"><div><div class="help">元の画像</div><canvas id="ceSrc" width="256" height="256"></canvas></div><div><div class="help">色分けした結果（レイヤー数: <span id="ceLayers">-</span>）</div><canvas id="ceDst" width="256" height="256"></canvas></div></div>' +
      '<div class="row"><button id="ceApply" class="primary" disabled>このグリフに適用</button><span class="help" id="ceMsg"></span></div>' +
      '<h3>④ 作った絵文字</h3>' +
      '<div class="row"><label class="inline"><span>表示</span><select id="ceFilter"><option value="all">絵文字すべて</option><option value="color">色付きのもの</option></select></label><span class="help" id="ceCount"></span></div>' +
      '<div id="ceGallery" class="cegal"></div>' +
      '<p class="help">クリックでベクターエディターが開きます。レイヤーの左から3つ目の☑で色を付けられます。</p>' +
      '</div></div>';
    root.addEventListener('click', onClick);
    root.addEventListener('change', onChange);
    root.addEventListener('input', function (e) { if (['ceK', 'ceSmooth', 'ceSpeck'].indexOf(e.target.id) >= 0) schedule(); });
    built = true;
  }

  function renderPalette() {
    $('#ceSwatches').innerHTML = palette().map(function (c, i) {
      return '<span class="cesw"><i style="background:' + c + '"></i><button data-copy="' + c + '" title="コピー">' + c + '</button><button data-delc="' + i + '" title="削除" aria-label="削除">×</button></span>';
    }).join('');
  }
  function isEmojiCp(cp) { return FS.Cats.of(cp) === 'emoji' || (cp >= 0x1F000 && cp <= 0x1FAFF) || (cp >= 0x2600 && cp <= 0x27BF); }
  function renderGallery() {
    var p = P(), keys = Object.keys(p.glyphs).map(Number).filter(function (cp) { var g = p.glyphs[cp]; return isEmojiCp(cp) || FS.colorLayers(g); }).sort(function (a, b) { return a - b; });
    if (ST.filter === 'color') keys = keys.filter(function (cp) { return FS.colorLayers(p.glyphs[cp]); });
    var nCol = Object.keys(p.glyphs).filter(function (cp) { return FS.colorLayers(p.glyphs[cp]); }).length;
    $('#ceCount').textContent = '色付き ' + nCol + '個 ／ 表示 ' + keys.length + '個';
    var m = p.metrics, S = 72, h = '';
    keys.slice(0, 600).forEach(function (cp) { h += '<button class="cecell" data-open="' + cp + '" title="U+' + FS.hex(cp) + '"><canvas width="' + S * 2 + '" height="' + S * 2 + '" data-cp="' + cp + '"></canvas><span>' + esc(String.fromCodePoint(cp)) + '</span></button>'; });
    var el = $('#ceGallery'); el.innerHTML = h || '<p class="help">まだ絵文字がありません。上の「絵文字を追加」から追加してください。</p>';
    el.querySelectorAll('canvas').forEach(function (cv) {
      var g = p.glyphs[+cv.dataset.cp], x = cv.getContext('2d'), W = cv.width, em = (m.ascender - m.descender) || 1, sc = Math.min(W * 0.9 / em, W * 0.9 / Math.max(g.advance, 1)), ox = (W - g.advance * sc) / 2, oy = (W - em * sc) / 2 + m.ascender * sc;
      var cl = FS.colorLayers(g);
      if (cl) cl.forEach(function (L) { x.globalAlpha = L.alpha; x.fillStyle = L.color || '#444'; FS.pixel.drawOutline(x, L.outline, ox, oy, sc); });
      else if (g.outline && g.outline.length) { x.fillStyle = '#888'; FS.pixel.drawOutline(x, g.outline, ox, oy, sc); }
      x.globalAlpha = 1;
    });
  }

  /* ---------- 絵文字の追加 ---------- */
  function addEmoji(list) {
    var p = P(), added = [], side0 = side();
    list.forEach(function (cp) { if (FS.validCp(cp) && added.indexOf(cp) < 0) added.push(cp); });
    if (!added.length) { A.toast('追加できる文字がありません', true); return; }
    var fresh = added.filter(function (cp) { return !p.glyphs[cp]; });
    A.register(added);
    fresh.forEach(function (cp) { var g = p.glyphs[cp]; if (g) { g.advance = side0; g.lsb = 0; g.rsb = 0; } });
    A.markDirty(); renderGallery();
    A.toast(fresh.length + '個を追加しました' + (added.length - fresh.length ? '（' + (added.length - fresh.length) + '個は登録済み）' : ''));
  }

  /* ---------- 画像 → 色付きレイヤー ---------- */
  function hexOf(r, g, b) { return '#' + [r, g, b].map(function (v) { return ('0' + Math.max(0, Math.min(255, Math.round(v))).toString(16)).slice(-2); }).join(''); }
  function rgbOf(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }

  function loadImage(file) {
    var url = URL.createObjectURL(file), img = new Image();
    return new Promise(function (res, rej) {
      img.onload = function () { URL.revokeObjectURL(url); res(img); };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('画像を読み込めませんでした')); };
      img.src = url;
    });
  }
  function workPixels(img) {
    var iw = img.naturalWidth || 512, ih = img.naturalHeight || 512, M = 256, s = M / Math.max(iw, ih);
    var W = Math.max(8, Math.round(iw * s)), H = Math.max(8, Math.round(ih * s));
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var x = cv.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, W, H);
    return { W: W, H: H, d: x.getImageData(0, 0, W, H).data };
  }
  function medianCut(items, k) {
    var boxes = [items];
    while (boxes.length < k) {
      var bi = -1, best = 0;
      boxes.forEach(function (b, i) {
        if (b.length < 2) return;
        var mn = [255, 255, 255], mx = [0, 0, 0]; b.forEach(function (c) { for (var q = 0; q < 3; q++) { if (c[q] < mn[q]) mn[q] = c[q]; if (c[q] > mx[q]) mx[q] = c[q]; } });
        var r = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]); if (r > best) { best = r; bi = i; }
      });
      if (bi < 0 || best < 4) break;
      var b0 = boxes[bi], mn2 = [255, 255, 255], mx2 = [0, 0, 0];
      b0.forEach(function (c) { for (var q = 0; q < 3; q++) { if (c[q] < mn2[q]) mn2[q] = c[q]; if (c[q] > mx2[q]) mx2[q] = c[q]; } });
      var ch = 0, rr = -1; for (var q2 = 0; q2 < 3; q2++) if (mx2[q2] - mn2[q2] > rr) { rr = mx2[q2] - mn2[q2]; ch = q2; }
      b0.sort(function (a, b) { return a[ch] - b[ch]; });
      var tot = 0; b0.forEach(function (c) { tot += c[3]; });
      var acc = 0, cut = 1; for (var i = 0; i < b0.length; i++) { acc += b0[i][3]; if (acc >= tot / 2) { cut = Math.min(Math.max(1, i + 1), b0.length - 1); break; } }
      boxes.splice(bi, 1, b0.slice(0, cut), b0.slice(cut));
    }
    return boxes.map(function (b) { var s = [0, 0, 0], n = 0; b.forEach(function (c) { s[0] += c[0] * c[3]; s[1] += c[1] * c[3]; s[2] += c[2] * c[3]; n += c[3]; }); return [s[0] / n, s[1] / n, s[2] / n]; });
  }
  function polyArea(pts) { var s = 0, n = pts.length; for (var i = 0; i < n; i++) { var p = pts[i], q = pts[(i + 1) % n]; s += p[0] * q[1] - q[0] * p[1]; } return s / 2; }
  function inPoly(pts, x, y) { var ins = false; for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) { var a = pts[i], b = pts[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) ins = !ins; } return ins; }

  function trace(px, o) {
    var W = px.W, H = px.H, d = px.d, N = W * H, i, x, y;
    var alpha = new Uint8Array(N), opaque = 0;
    for (i = 0; i < N; i++) { alpha[i] = d[i * 4 + 3] >= 128 ? 1 : 0; opaque += alpha[i]; }
    /* 背景を消す: 四隅が不透明でほぼ同じ色なら、外側から塗りつぶして消す */
    if (o.bg === 'auto' && opaque > N * 0.9) {
      var cr = [[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1]].map(function (c) { var k = (c[1] * W + c[0]) * 4; return [d[k], d[k + 1], d[k + 2]]; });
      var same = cr.every(function (c) { return Math.abs(c[0] - cr[0][0]) + Math.abs(c[1] - cr[0][1]) + Math.abs(c[2] - cr[0][2]) < 60; });
      if (same) {
        var bgc = cr[0], seen = new Uint8Array(N), stack = [];
        function near(k) { var q = k * 4; return Math.abs(d[q] - bgc[0]) + Math.abs(d[q + 1] - bgc[1]) + Math.abs(d[q + 2] - bgc[2]) < 54; }
        for (x = 0; x < W; x++) { stack.push(x, (H - 1) * W + x); } for (y = 0; y < H; y++) { stack.push(y * W, y * W + W - 1); }
        while (stack.length) { var k = stack.pop(); if (seen[k] || !alpha[k] || !near(k)) continue; seen[k] = 1; alpha[k] = 0; var kx = k % W, ky = (k / W) | 0; if (kx > 0) stack.push(k - 1); if (kx < W - 1) stack.push(k + 1); if (ky > 0) stack.push(k - W); if (ky < H - 1) stack.push(k + W); }
      }
    }
    /* 色の決定 */
    var hist = new Map();
    for (i = 0; i < N; i++) if (alpha[i]) { var q = i * 4, key = (d[q] >> 3) << 10 | (d[q + 1] >> 3) << 5 | (d[q + 2] >> 3), h = hist.get(key); if (!h) { h = [0, 0, 0, 0]; hist.set(key, h); } h[0] += d[q]; h[1] += d[q + 1]; h[2] += d[q + 2]; h[3]++; }
    var items = []; hist.forEach(function (h) { items.push([h[0] / h[3], h[1] / h[3], h[2] / h[3], h[3]]); });
    if (!items.length) return { layers: [], W: W, H: H };
    var centers = o.usePal ? o.palette.map(rgbOf) : medianCut(items, o.k);
    var cache = new Int16Array(32768).fill(-1), lab = new Int16Array(N).fill(-1), area = new Array(centers.length).fill(0);
    for (i = 0; i < N; i++) if (alpha[i]) {
      var q2 = i * 4, key2 = (d[q2] >> 3) << 10 | (d[q2 + 1] >> 3) << 5 | (d[q2 + 2] >> 3), c = cache[key2];
      if (c < 0) { var bd = 1e12; centers.forEach(function (ce, ci) { var dd = (ce[0] - d[q2]) * (ce[0] - d[q2]) + (ce[1] - d[q2 + 1]) * (ce[1] - d[q2 + 1]) + (ce[2] - d[q2 + 2]) * (ce[2] - d[q2 + 2]); if (dd < bd) { bd = dd; c = ci; } }); cache[key2] = c; }
      lab[i] = c; area[c]++;
    }
    /* 多数決フィルター: 境目の細い中間色の帯を周りの色に吸収させる */
    for (var pass = 0; pass < 2; pass++) {
      var lab2 = lab.slice();
      for (y = 1; y < H - 1; y++) for (x = 1; x < W - 1; x++) {
        var ii = y * W + x; if (lab[ii] < 0) continue;
        var cnt = {}, bestL = lab[ii], bestN = 0, own = 0;
        for (var ddy = -1; ddy <= 1; ddy++) for (var ddx = -1; ddx <= 1; ddx++) { var l = lab[ii + ddy * W + ddx]; if (l < 0) continue; cnt[l] = (cnt[l] || 0) + 1; if (l === lab[ii]) own = cnt[l]; }
        for (var kk in cnt) if (cnt[kk] > bestN) { bestN = cnt[kk]; bestL = +kk; }
        if (bestN > own + 1) lab2[ii] = bestL;
      }
      lab = lab2;
    }
    area.fill(0); for (i = 0; i < N; i++) if (lab[i] >= 0) area[lab[i]]++;
    var order = centers.map(function (_, i2) { return i2; }).filter(function (i2) { return area[i2] > Math.max(4, o.speck); }).sort(function (a, b) { return area[b] - area[a]; });
    var layers = [], marching = FS.imgproc.marching, simp = FS.imgproc.simplifyClosed, toNodes = FS.imgproc.toNodes;
    var side0 = o.side, sc = side0 * 0.92 / Math.max(W, H), cx = o.adv / 2, cy = (o.asc + o.desc) / 2;
    order.forEach(function (ci, oi) {
      var k2 = 2, w = W * k2 + 6, hh = H * k2 + 6, raw = new Float32Array(w * hh), j, i3;
      var mask = new Uint8Array(N); for (i3 = 0; i3 < N; i3++) mask[i3] = lab[i3] === ci ? 1 : 0;
      if (oi > 0) { var m2 = mask.slice(); for (y = 0; y < H; y++) for (x = 0; x < W; x++) { if (mask[y * W + x]) continue; var hit = 0; for (var dy = -1; dy <= 1 && !hit; dy++) for (var dx = -1; dx <= 1; dx++) { var xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H && mask[yy * W + xx]) { hit = 1; break; } } if (hit) m2[y * W + x] = 1; } mask = m2; }
      for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (mask[y * W + x]) for (j = 0; j < k2; j++) for (i3 = 0; i3 < k2; i3++) raw[(y * k2 + j + 3) * w + x * k2 + i3 + 3] = 1;
      var f = new Float32Array(w * hh);
      for (y = 1; y < hh - 1; y++) for (x = 1; x < w - 1; x++) { var s = 0; for (var ddy = -1; ddy <= 1; ddy++) for (var ddx = -1; ddx <= 1; ddx++) s += raw[(y + ddy) * w + x + ddx]; f[y * w + x] = s / 9; }
      var loops = marching(f, w, hh, 0.45).map(function (pts) { return pts.map(function (p) { return [(p[0] - 3 + 0.5) / k2, (p[1] - 3 + 0.5) / k2]; }); })
        .filter(function (pts) { return Math.abs(polyArea(pts)) >= o.speck; }).slice(0, 300);
      var paths = [];
      loops.forEach(function (pts, li) {
        var sp = simp(pts, o.eps); if (sp.length < 3) return;
        var depth = 0, p0 = sp[0]; loops.forEach(function (m, lj) { if (lj !== li && inPoly(m, p0[0] + 1e-3, p0[1] + 1e-3)) depth++; });
        var nodes = toNodes(sp, o.corner).map(function (n) { function tx(v) { return Math.round((cx + (v - W / 2) * sc) * 10) / 10; } function ty(v) { return Math.round((cy - (v - H / 2) * sc) * 10) / 10; } var r = { x: tx(n.x), y: ty(n.y) }; if (n.ix != null) { r.ix = tx(n.ix); r.iy = ty(n.iy); r.ox = tx(n.ox); r.oy = ty(n.oy); } return r; });
        paths.push({ closed: true, fill: true, hole: depth % 2 === 1, stroke: 0, cap: 'round', join: 'round', nodes: nodes });
      });
      if (paths.length) layers.push({ color: hexOf(centers[ci][0], centers[ci][1], centers[ci][2]), paths: paths });
    });
    return { layers: layers, W: W, H: H };
  }
  function toData(r) {
    var n = 1, layers = r.layers.map(function (L, i) {
      return { id: 'l' + (i + 1), name: '色' + (i + 1), visible: true, locked: false, color: L.color, paths: L.paths.map(function (p) { p.id = 'p' + (n++); return p; }) };
    });
    return { layers: layers, active: layers.length ? layers[layers.length - 1].id : 'l1', nextId: n + layers.length + 5 };
  }

  function params() {
    var m = P().metrics, side0 = side();
    var k = Math.max(2, Math.min(16, Math.round(Number($('#ceK').value) || 6))), sm = Number($('#ceSmooth').value) / 10;
    return { k: k, eps: sm, corner: 55, speck: Number($('#ceSpeck').value), bg: $('#ceBg').value, usePal: $('#cePal').checked, palette: palette(), side: side0, adv: side0, asc: m.ascender, desc: m.descender };
  }
  function schedule() { clearTimeout(ST.timer); ST.timer = setTimeout(update, 200); }
  function update() {
    if (!ST.img) return;
    var o = params(); if (o.usePal && !o.palette.length) { $('#ceMsg').textContent = 'パレットに色がありません'; return; }
    var r;
    try { r = trace(ST.img, o); } catch (e) { $('#ceMsg').textContent = '変換に失敗しました: ' + e.message; return; }
    ST.result = { data: r.layers.length ? toData(r) : null, adv: o.adv };
    $('#ceLayers').textContent = r.layers.length;
    $('#ceApply').disabled = !r.layers.length;
    $('#ceMsg').textContent = r.layers.length ? '' : '色を見つけられませんでした（背景の設定や画像を確認してください）';
    var cv = $('#ceDst'), x = cv.getContext('2d'), S = cv.width; x.clearRect(0, 0, S, S);
    x.fillStyle = '#f4f4f4'; x.fillRect(0, 0, S, S);
    if (ST.result.data) {
      var m = P().metrics, em = m.ascender - m.descender, sc = S / Math.max(em, o.adv), oy = (S - em * sc) / 2 + m.ascender * sc, ox = (S - o.adv * sc) / 2;
      FS.colorLayers({ mode: 'vector', data: ST.result.data }).forEach(function (L) { x.globalAlpha = L.alpha; x.fillStyle = L.color; FS.pixel.drawOutline(x, L.outline, ox, oy, sc); }); x.globalAlpha = 1;
    }
  }
  function drawSrc(img) {
    var cv = $('#ceSrc'), x = cv.getContext('2d'), S = cv.width; x.clearRect(0, 0, S, S); x.fillStyle = '#f4f4f4'; x.fillRect(0, 0, S, S);
    var s = S / Math.max(img.naturalWidth || 512, img.naturalHeight || 512); x.drawImage(img, 0, 0, (img.naturalWidth || 512) * s, (img.naturalHeight || 512) * s);
  }

  function apply() {
    var p = P(), t = Array.from($('#ceTarget').value.trim())[0];
    if (!t) { A.toast('対象の文字を入力してください（例: 😀）', true); return; }
    var cp = t.codePointAt(0); if (!FS.validCp(cp)) { A.toast('この文字は登録できません', true); return; }
    if (!ST.result || !ST.result.data) return;
    function go() {
      if (!p.glyphs[cp]) A.register([cp]);
      var g = p.glyphs[cp]; if (!g) return;
      var data = JSON.parse(JSON.stringify(ST.result.data));
      g.mode = 'vector'; g.data = data; g.outline = FS.vector.outline(data); g.advance = ST.result.adv; g.status = 'done';
      var bb = FS.vector.bbox(g.outline); if (bb) { g.lsb = Math.round(bb.minx); g.rsb = Math.round(g.advance - bb.maxx); }
      A.glyphChanged(cp); A.reload(); A.markDirty(); renderGallery();
      A.toast('「' + t + '」に色付きグリフを作りました（' + data.layers.length + 'レイヤー）');
    }
    var ex = p.glyphs[cp];
    if (ex && ex.outline && ex.outline.length) A.ask('置き換え', '「' + t + '」にはすでに形があります。色付きの形で置き換えますか？', '置き換える', true).then(function (ok) { if (ok) go(); });
    else go();
  }

  /* ---------- イベント ---------- */
  function onClick(e) {
    var b = e.target.closest('button'); if (!b) return;
    var pal = palette();
    if (b.id === 'ceAddColor') { var c = $('#ceNewColor').value.toLowerCase(); if (pal.indexOf(c) < 0) { if (pal.length >= 32) { A.toast('パレットは32色までです', true); return; } pal.push(c); A.markDirty(); renderPalette(); } }
    else if (b.id === 'ceResetPal') { P().settings.palette = DEFP.slice(); A.markDirty(); renderPalette(); }
    else if (b.dataset.delc !== undefined) { pal.splice(+b.dataset.delc, 1); A.markDirty(); renderPalette(); }
    else if (b.dataset.copy) { if (navigator.clipboard) navigator.clipboard.writeText(b.dataset.copy).then(function () { A.toast(b.dataset.copy + ' をコピーしました'); }, function () { A.toast('コピーできませんでした', true); }); }
    else if (b.id === 'ceAdd') { addEmoji(Array.from($('#ceInput').value).map(function (c) { return c.codePointAt(0); }).filter(function (cp) { return cp > 0x7F; })); $('#ceInput').value = ''; }
    else if (b.id === 'ceAddAll') { addEmoji(FS.Cats.byId('emoji').cps.slice()); }
    else if (b.id === 'ceApply') apply();
    else if (b.dataset.open) { var og = P().glyphs[+b.dataset.open]; if (og && og.mode === 'pixel' && FS.PixelEditor.open) FS.PixelEditor.open(+b.dataset.open); else FS.VectorEditor.open(+b.dataset.open); }
  }
  function onChange(e) {
    var t = e.target;
    if (t.id === 'ceFile') {
      var f = t.files && t.files[0]; t.value = ''; if (!f) return;
      if (f.size > 20 * 1048576) { A.toast('画像が大きすぎます（20MBまで）', true); return; }
      loadImage(f).then(function (img) { ST.img = workPixels(img); drawSrc(img); update(); }).catch(function (er) { A.toast(er.message, true); });
    } else if (t.id === 'ceFilter') { ST.filter = t.value; renderGallery(); }
    else if (['ceK', 'ceBg', 'cePal'].indexOf(t.id) >= 0) schedule();
  }

  function show() {
    if (!built) build();
    renderPalette(); renderGallery(); update();
  }
  FS.ColorEmoji = { init: function (app) { A = app; }, show: show, hide: function () { }, reset: function () { ST.img = null; ST.result = null; if (built) { $('#ceApply').disabled = true; $('#ceLayers').textContent = '-'; } } };
})();

/* ============================================================
 * ===== ファイル: custom-glyphs.js (独自グリフ。Font Studio への追加機能) =====
 * ============================================================ */
;/* Font Studio — custom-glyphs.js : 独自グリフ（PUAに割り当てる／割り当てなし）の管理と入力パレット
 *
 * 独自グリフ = Unicodeに通常は登録されていない文字・記号・イラストなどを、フォント内のグリフとして作ったもの。
 * ・データは通常の文字と同じ P.glyphs[キー] に入れる（だから既存のピクセル／ベクターエディター・保存・JSON・書き出しがそのまま使える）
 *     キー = 割り当てたPUAのコードポイント（U+E000〜U+F8FF、U+F0000〜、U+100000〜）
 *     割り当てなし = 内部用のキー U+10F000〜U+10FFFD を使う。P.custom[キー].un === true の印があるグリフで、cmapには入れず、グリフとしてだけ収録する
 * ・名前・メモ・割り当て状態は P.custom[キー] = { name, note, un, created, updated } に入れる（JSONバックアップ・IndexedDBにも入る）
 * ・PUAのコード(E000など)を持つグリフは、P.custom に登録がなくても独自グリフとして扱う（既存フォントから取り込んだPUA文字も含む） */
(function () {
  'use strict';
  var FS = window.FS = window.FS || {};
  var esc = FS.esc, hex = FS.hex;
  var A = null;
  var UN_LO = 0x10F000, UN_HI = 0x10FFFD;                       // 割り当てなしグリフの内部キー
  var PUA = [[0xE000, 0xF8FF], [0xF0000, 0xFFFFD], [0x100000, 0x10FFFD]];
  var AUTO_RANGES = [[0xE000, 0xF8FF], [0xF0000, 0xFFFFD], [0x100000, UN_LO - 1]];

  /* ================= データ操作（画面なし） ================= */
  function isPUA(cp) { for (var i = 0; i < PUA.length; i++) if (cp >= PUA[i][0] && cp <= PUA[i][1]) return true; return false; }
  function isReserved(cp) { return cp >= UN_LO && cp <= UN_HI; }
  function meta(P, key) { return (P.custom && P.custom[key]) || null; }
  function isUn(P, key) { var m = meta(P, key); return !!(m && m.un && P.glyphs[key]); }
  function isCustom(P, key) { return !!P.glyphs[key] && (isUn(P, key) || !!meta(P, key) || isPUA(+key)); }
  function nameOf(P, key) { var m = meta(P, key); return m && m.name ? m.name : ''; }
  function codeText(P, key) { return isUn(P, key) ? '未割り当て' : 'U+' + hex(+key); }
  function title(P, key) { /* 編集画面の見出し */
    key = +key;
    if (!P || !isCustom(P, key)) return String.fromCodePoint(key) + '　U+' + hex(key);
    return (nameOf(P, key) || '独自グリフ') + '　' + codeText(P, key);
  }
  function list(P) { /* 独自グリフのキー一覧（割り当て済み→コード順、未割り当て→作成順） */
    var a = Object.keys(P.glyphs).map(Number).filter(function (k) { return isCustom(P, k); });
    return a.sort(function (x, y) {
      var ux = isUn(P, x), uy = isUn(P, y);
      if (ux !== uy) return ux ? 1 : -1;
      if (!ux) return x - y;
      var cx = (meta(P, x) || {}).created || 0, cy = (meta(P, y) || {}).created || 0;
      return cx - cy || x - y;
    });
  }
  function cleanName(s) { return String(s || '').replace(/[\u0000-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40); }
  function cleanNote(s) { return String(s || '').replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '').slice(0, 200); }
  function nameTaken(P, name, exceptKey) {
    var lc = name.toLowerCase();
    return list(P).some(function (k) { return k !== exceptKey && nameOf(P, k).toLowerCase() === lc; });
  }
  function uniqueName(P, base) {
    var n = base + ' のコピー', i = 2;
    while (nameTaken(P, n)) n = base + ' のコピー ' + (i++);
    return n.slice(0, 40);
  }
  /* 「E000」「U+E000」「0xE000」または文字そのもの → コードポイント */
  function parseCode(t) {
    t = String(t || '').trim(); if (!t) return null;
    var m = /^(?:u\+|0x)?([0-9a-f]{1,6})$/i.exec(t);
    if (m) return parseInt(m[1], 16);
    var a = Array.from(t); return a.length === 1 ? a[0].codePointAt(0) : null;
  }
  function checkCp(P, cp, exceptKey) {
    if (cp === null || !isFinite(cp)) return 'コードポイントを入力してください（例: E000 または U+E000）';
    if (!FS.validCp(cp)) return 'U+' + hex(cp) + ' は使えないコードです';
    if (!isPUA(cp)) return 'U+' + hex(cp) + ' は私用領域（PUA）ではありません。独自グリフには U+E000〜U+F8FF（ほか U+F0000〜、U+100000〜）を使ってください。通常のUnicode文字は「グリフ」画面で編集できます';
    if (isReserved(cp)) return 'U+' + hex(cp) + ' は「割り当てなし」のグリフ用に内部で使う範囲です。別のコードを指定してください';
    if (P.glyphs[cp] && cp !== exceptKey) {
      var nm = nameOf(P, cp);
      return 'U+' + hex(cp) + ' はすでに使われています' + (nm ? '（' + nm + '）' : '');
    }
    return '';
  }
  function autoCp(P) {
    for (var r = 0; r < AUTO_RANGES.length; r++) for (var c = AUTO_RANGES[r][0]; c <= AUTO_RANGES[r][1]; c++) if (!P.glyphs[c]) return c;
    return null;
  }
  function unKey(P) { for (var c = UN_HI; c >= UN_LO; c--) if (!P.glyphs[c]) return c; return null; }
  function pickKey(P, mode, code, exceptKey) { /* → {key} | {error} */
    if (mode === 'none') { var u = unKey(P); return u === null ? { error: '割り当てなしのグリフは最大' + (UN_HI - UN_LO + 1) + '個までです' } : { key: u }; }
    if (mode === 'manual') { var cp = parseCode(code), e = checkCp(P, cp, exceptKey); return e ? { error: e } : { key: cp }; }
    var a = autoCp(P); return a === null ? { error: '使えるPUAのコードに空きがありません' } : { key: a };
  }
  function create(P, o) {
    var name = cleanName(o.name);
    if (!name) return { error: '名前を入力してください' };
    if (nameTaken(P, name)) return { error: '「' + name + '」という名前は、ほかの独自グリフですでに使われています' };
    var ps = String(o.ps || '').trim();
    if (ps && !validPs(ps)) return { error: 'フォント内のグリフ名は、英字で始まる半角英数と . _ だけで入力してください（例: sans_face）' };
    if (ps && psTaken(P, ps, null)) return { error: 'フォント内のグリフ名「' + ps + '」は、ほかの独自グリフですでに使われています' };
    var k = pickKey(P, o.mode, o.code); if (k.error) return k;
    var g = FS.store.makeGlyph(k.key, P.metrics); FS.store.applyNewGrid(g, P.metrics, P.settings.newGrid);
    g.advance = o.wide === false ? Math.round(P.metrics.upm * 0.6) : P.metrics.upm;
    P.glyphs[k.key] = g;
    if (!P.custom) P.custom = {};
    var now = Date.now();
    P.custom[k.key] = { name: name, note: cleanNote(o.note), un: o.mode === 'none', ps: ps, created: now, updated: now };
    return { key: k.key };
  }
  function remap(P, from, to) { /* 割り当てを変えたとき、カーニング・合字・置換の参照も付け替える */
    (P.kerning || []).forEach(function (k) { if (k.left === from) k.left = to; if (k.right === from) k.right = to; });
    (P.ligatures || []).forEach(function (l) { l.seq = l.seq.map(function (c) { return c === from ? to : c; }); if (l.glyph === from) l.glyph = to; });
    (P.substitutions || []).forEach(function (r) { if (r.from === from) r.from = to; if (r.to === from) r.to = to; });
  }
  function reassign(P, key, o) { /* 割り当て（コード）の変更 */
    var cur = isUn(P, key) ? 'none' : 'assigned';
    if (o.mode === 'none' && cur === 'none') return { key: key };
    var k = pickKey(P, o.mode, o.code, key); if (k.error) return k;
    if (k.key === key) return { key: key };
    var g = P.glyphs[key], m = P.custom && P.custom[key] || { name: '', note: '', created: Date.now() };
    delete P.glyphs[key]; if (P.custom) delete P.custom[key];
    g.cp = k.key; P.glyphs[k.key] = g;
    m.un = o.mode === 'none'; m.updated = Date.now();
    if (!P.custom) P.custom = {};
    P.custom[k.key] = m;
    remap(P, key, k.key);
    return { key: k.key };
  }
  function duplicate(P, key) {
    var src = P.glyphs[key]; if (!src) return { error: 'グリフが見つかりません' };
    var un = isUn(P, key), k = pickKey(P, un ? 'none' : 'auto'); if (k.error) return k;
    var g = FS.store.clone(src); g.cp = k.key; P.glyphs[k.key] = g;
    var base = nameOf(P, key) || '独自グリフ', now = Date.now(), m = meta(P, key) || {};
    if (!P.custom) P.custom = {};
    P.custom[k.key] = { name: uniqueName(P, base), note: cleanNote(m.note), un: un, ps: '', created: now, updated: now };
    return { key: k.key };
  }
  function remove(P, key) { /* → 一緒に消した参照の数 */
    delete P.glyphs[key]; if (P.custom) delete P.custom[key];
    var n = 0, k0 = (P.kerning || []).length, l0 = (P.ligatures || []).length, s0 = (P.substitutions || []).length;
    P.kerning = (P.kerning || []).filter(function (k) { return k.left !== key && k.right !== key; });
    P.ligatures = (P.ligatures || []).filter(function (l) { return l.glyph !== key && l.seq.indexOf(key) < 0; });
    P.substitutions = (P.substitutions || []).filter(function (r) { return r.from !== key && r.to !== key; });
    n = (k0 - P.kerning.length) + (l0 - P.ligatures.length) + (s0 - P.substitutions.length);
    return n;
  }
  /* TTFに入れるグリフ名（PostScript名）: 先頭は英字、あとは半角英数と . _ だけ（最大40字）。
   * 「フォント内のグリフ名」欄(ps)があればそれを使い、なければ名前が全部半角英数のときだけ名前をそのまま使う。
   * 日本語の名前は post テーブルに入れられないので、そのときは標準名（uniE000 など）になる。名前とコードの対応は JSON と CSV に残る */
  function validPs(t) { return /^[A-Za-z][A-Za-z0-9._]{0,39}$/.test(t) && t !== '.notdef'; }
  function psName(P, key) {
    var m = meta(P, key); if (!m) return '';
    if (m.ps && validPs(m.ps)) return m.ps;
    var s = String(m.name || '').replace(/\s+/g, '_');
    return validPs(s) ? s : '';
  }
  function psTaken(P, ps, exceptKey) {
    return list(P).some(function (k) { return k !== exceptKey && psName(P, k) === ps; });
  }
  function csv(P) {
    function q(v) { v = String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
    var rows = [['名前', 'コードポイント', '文字(PUA)', '状態', '文字幅', 'メモ', 'フォント内のグリフ名']];
    list(P).forEach(function (k) {
      var g = P.glyphs[k], un = isUn(P, k);
      rows.push([nameOf(P, k), un ? '' : 'U+' + hex(k), un ? '' : String.fromCodePoint(k), un ? '割り当てなし' : 'PUA', g.advance, (meta(P, k) || {}).note || '', psName(P, k)]);
    });
    return '\uFEFF' + rows.map(function (r) { return r.map(q).join(','); }).join('\r\n') + '\r\n';
  }

  FS.Custom = {
    isPUA: isPUA, isUn: isUn, isCustom: isCustom, nameOf: nameOf, codeText: codeText, title: title, list: list, psName: psName,
    parseCode: parseCode, checkCp: checkCp, autoCp: autoCp, create: create, reassign: reassign, duplicate: duplicate, remove: remove, csv: csv,
    cleanName: cleanName, init: init, show: show, hide: function () { }, reset: reset,
    focus: function (key) { V.sel = key; V.filter = 'all'; V.query = ''; if (V.built) $('#cgSearch').value = ''; },
    UN_LO: UN_LO, UN_HI: UN_HI
  };

  /* ================= 画面: 独自グリフ ================= */
  var V = { built: false, root: null, grid: null, sel: null, filter: 'all', query: '', palette: false, thumbs: new Map(), items: [], raf: 0 };
  var $ = function (s) { return V.root.querySelector(s); };
  function P() { return A.project(); }
  function reset() { V.sel = null; V.filter = 'all'; V.query = ''; V.thumbs.clear(); if (V.built) { $('#cgSearch').value = ''; $('#cgText').value = ''; } }

  function thumb(key, g) {
    var c = V.thumbs.get(key), sig = (g.outline ? g.outline.length : 0) + ':' + g.advance + ':' + g.height;
    if (!c || c.o !== g.outline || c.sig !== sig) { c = { o: g.outline, sig: sig, u: FS.thumbURL(g, P().metrics) }; V.thumbs.set(key, c); }
    return c.u;
  }
  function hasArt(g) { return !!(g.outline && g.outline.length); }

  function matches(p, key) {
    var q = V.query.trim().toLowerCase(), f = V.filter, g = p.glyphs[key], un = isUn(p, key);
    if (f === 'assigned' && un) return false;
    if (f === 'un' && !un) return false;
    if (f === 'drawn' && !hasArt(g)) return false;
    if (f === 'empty' && hasArt(g)) return false;
    if (!q) return true;
    if (nameOf(p, key).toLowerCase().indexOf(q) >= 0) return true;
    var note = ((meta(p, key) || {}).note || '').toLowerCase();
    if (note && note.indexOf(q) >= 0) return true;
    var qc = q.replace(/^u\+|^0x/, '');
    if (!un && /^[0-9a-f]{1,6}$/.test(qc) && hex(key).toLowerCase().indexOf(qc) >= 0) return true;
    var a = Array.from(V.query.trim());
    if (!un && a.length === 1 && a[0].codePointAt(0) === key) return true;
    return false;
  }

  function cellHTML(key, x, y) {
    var p = P(), g = p.glyphs[key]; if (!g) return '';
    var un = isUn(p, key), nm = nameOf(p, key);
    var cls = 'cell reg cg' + (V.sel === key ? ' sel' : '') + (un ? ' un' : '');
    return '<div class="' + cls + '" data-cp="' + key + '" style="transform:translate(' + x + 'px,' + y + 'px)" role="option" aria-selected="' + (V.sel === key) +
      '" title="' + esc((nm || '名前なし') + '（' + codeText(p, key) + '）') + '">' +
      (hasArt(g) ? '<img class="ch art" alt="" src="' + thumb(key, g) + '">' : '<span class="ch noart">＋</span>') +
      '<span class="cn">' + esc(nm || '名前なし') + '</span><span class="cd">' + (un ? '未割り当て' : hex(key)) + '</span>' +
      '<i class="dot s-' + g.status + '"></i></div>';
  }

  function build() {
    if (V.built) return;
    var root = V.root = document.getElementById('v-custom');
    root.innerHTML =
      '<div class="gwrap cgwrap">' +
      '<aside id="cgCats" class="cats" aria-label="絞り込み"></aside>' +
      '<div class="gmain">' +
      '<div class="gbar">' +
      '<input id="cgSearch" type="search" placeholder="名前・コード（E000 / U+E000）で検索" aria-label="独自グリフを検索">' +
      '<div class="row" role="group" aria-label="表示モード"><button id="cgModeManage" aria-pressed="true" title="一覧から選んで、名前・割り当て・編集を行います">管理</button>' +
      '<button id="cgModePalette" aria-pressed="false" title="クリックした独自グリフの文字を、下の入力欄に入力します">入力パレット</button></div>' +
      '<button id="cgNew" class="primary">独自グリフを追加…</button>' +
      '<button id="cgCsv" title="名前とコードポイントの対応表をCSVで保存します">対応表をCSVで保存</button>' +
      '</div>' +
      '<div id="cgNote" class="gnote"></div>' +
      '<div id="cgScroll" class="vscroll" tabindex="0" aria-label="独自グリフ一覧"><div class="vspacer"></div><div class="vlayer"></div></div>' +
      '<div id="cgDock" class="cgdock" hidden>' +
      '<div class="cgdock-h"><b>入力欄</b><span class="help">一覧のグリフをクリックすると、その文字がここに入力されます。キーボードで普通の文字も入力できます。独自グリフの文字は、入力欄ではシステムのフォントで表示されるため□のように見えます。下のプレビューが、このフォントでの見え方です。</span></div>' +
      '<textarea id="cgText" rows="2" placeholder="ここに入力（例: 独自グリフをクリックして並べる）" aria-label="入力欄"></textarea>' +
      '<canvas id="cgPrev" class="cgprev" height="120" aria-label="入力した文字のプレビュー（このフォントで描画）"></canvas>' +
      '<div class="row"><button id="cgCopy" class="primary">文字をコピー</button><button id="cgBack">1文字消す</button><button id="cgClear">クリア</button>' +
      '<span class="help" id="cgDockNote"></span></div>' +
      '</div>' +
      '</div>' +
      '<aside id="cgPanel" class="gpanel" aria-label="独自グリフの詳細"></aside>' +
      '</div>';
    V.grid = new FS.VGrid($('#cgScroll'), cellHTML);
    V.grid.cw = 96; V.grid.ch = 112;
    $('#cgScroll .vlayer').addEventListener('click', onCell);
    $('#cgScroll .vlayer').addEventListener('dblclick', function (e) {
      var c = e.target.closest('.cell'); if (!c || V.palette) return; A.openEditor(+c.dataset.cp);
    });
    $('#cgCats').addEventListener('click', function (e) {
      var b = e.target.closest('[data-f]'); if (!b) return; V.filter = b.dataset.f; refresh(false);
    });
    var st = 0;
    $('#cgSearch').addEventListener('input', function (e) { clearTimeout(st); st = setTimeout(function () { V.query = e.target.value; refresh(false); }, 140); });
    $('#cgModeManage').addEventListener('click', function () { setMode(false); });
    $('#cgModePalette').addEventListener('click', function () { setMode(true); });
    $('#cgNew').addEventListener('click', addDialog);
    $('#cgCsv').addEventListener('click', saveCsv);
    $('#cgPanel').addEventListener('click', onPanelClick);
    $('#cgPanel').addEventListener('change', onPanelChange);
    $('#cgText').addEventListener('input', drawPrev);
    $('#cgCopy').addEventListener('click', copyText);
    $('#cgBack').addEventListener('click', function () {
      var t = $('#cgText'), a = Array.from(t.value); a.pop(); t.value = a.join(''); drawPrev(); t.focus();
    });
    $('#cgClear').addEventListener('click', function () { $('#cgText').value = ''; drawPrev(); $('#cgText').focus(); });
    if (window.ResizeObserver) new ResizeObserver(function () { drawPrev(); }).observe($('#cgPrev'));
    new MutationObserver(function () { drawPrev(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); /* ライト/ダーク切り替えでプレビューの色を付け直す */
    V.built = true;
  }

  function setMode(pal) {
    V.palette = pal;
    $('#cgModeManage').setAttribute('aria-pressed', String(!pal));
    $('#cgModePalette').setAttribute('aria-pressed', String(pal));
    $('#cgDock').hidden = !pal;
    V.grid.sig = ''; V.grid.schedule(); renderPanel(); drawPrev();
  }

  function refresh(keepScroll) {
    var p = P(); if (!p) return;
    var all = list(p), un = all.filter(function (k) { return isUn(p, k); }).length, drawn = all.filter(function (k) { return hasArt(p.glyphs[k]); }).length;
    function btn(f, name, n) { return '<button data-f="' + f + '" aria-current="' + (V.filter === f) + '"><span>' + name + '</span><span class="cnt">' + n + '</span></button>'; }
    $('#cgCats').innerHTML = btn('all', 'すべて', all.length) + '<hr>' + btn('assigned', 'PUAに割り当て済み', all.length - un) + btn('un', '割り当てなし', un) +
      '<hr>' + btn('drawn', '描画あり', drawn) + btn('empty', '未描画', all.length - drawn);
    V.items = all.filter(function (k) { return matches(p, k); });
    if (V.sel !== null && !p.glyphs[V.sel]) V.sel = null;
    $('#cgNote').textContent = '独自グリフ ' + V.items.length.toLocaleString() + '個' + (V.items.length !== all.length ? '（全 ' + all.length.toLocaleString() + '個中）' : '') +
      (all.length ? '' : '　— 「独自グリフを追加…」から作れます');
    V.grid.setItems(V.items, keepScroll);
    renderPanel(); drawPrev();
  }
  function show() {
    build(); V.thumbs.clear(); refresh(true);
  }

  function select(key) { V.sel = key; V.grid.invalidate(); renderPanel(); }
  function onCell(e) {
    var c = e.target.closest('.cell'); if (!c) return;
    var key = +c.dataset.cp, p = P();
    select(key);
    if (V.palette) insertChar(key);
  }
  function insertChar(key) {
    var p = P();
    if (isUn(p, key)) { A.toast('「' + (nameOf(p, key) || '名前なし') + '」は割り当てなしのため、文字として入力できません。右のパネルでコードを割り当ててください', true); return; }
    var t = $('#cgText'), ch = String.fromCodePoint(key), s = t.selectionStart, e = t.selectionEnd;
    if (s === null || s === undefined) { s = e = t.value.length; }
    t.value = t.value.slice(0, s) + ch + t.value.slice(e);
    t.selectionStart = t.selectionEnd = s + ch.length;
    drawPrev();
  }
  function copyText() {
    var v = $('#cgText').value; if (!v) { A.toast('入力欄が空です', true); return; }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(v).then(function () { A.toast('コピーしました（独自グリフは、このフォントをインストールすると表示されます）'); }, function () { A.toast('コピーできませんでした。入力欄の文字を選択してコピーしてください', true); });
    else A.toast('コピーできません。入力欄の文字を選択してコピーしてください', true);
  }

  /* ---- 入力欄のプレビュー: このフォントの輪郭で描く ---- */
  function pathOf(outline) {
    var p = new Path2D();
    outline.forEach(function (c) {
      var N = c.nodes, n = N.length; if (!n) return;
      p.moveTo(N[0].x, N[0].y);
      var segs = c.closed ? n : n - 1;
      for (var i = 0; i < segs; i++) {
        var a = N[i], b = N[(i + 1) % n];
        if (a.ox != null || b.ix != null) p.bezierCurveTo(a.ox != null ? a.ox : a.x, a.oy != null ? a.oy : a.y, b.ix != null ? b.ix : b.x, b.iy != null ? b.iy : b.y, b.x, b.y);
        else if (!(c.closed && i === n - 1)) p.lineTo(b.x, b.y);
      }
      if (c.closed) p.closePath();
    });
    return p;
  }
  function drawPrev() {
    if (!V.built || !V.palette) return;
    if (V.raf) return;
    V.raf = requestAnimationFrame(function () { V.raf = 0; paintPrev(); });
  }
  function paintPrev() {
    var p = P(), cv = $('#cgPrev'); if (!p || !cv) return;
    var text = $('#cgText').value, m = p.metrics, upm = m.upm, px = 64, s = px / upm, dpr = window.devicePixelRatio || 1;
    var W = Math.max(200, cv.clientWidth || 600), lineH = Math.round((m.ascender - m.descender + (m.lineGap || 0)) * s) + 6;
    var kern = new Map(); (p.kerning || []).forEach(function (k) { kern.set(k.left * 0x200000 + k.right, k.value); });
    var chars = Array.from(text), x = 8, y = 0, lines = 1, ops = [], missing = 0, prev = null;
    chars.forEach(function (ch) {
      if (ch === '\n') { x = 8; lines++; prev = null; return; }
      var cp = ch.codePointAt(0), g = p.glyphs[cp], adv = g ? g.advance : Math.round(upm * 0.5);
      if (!g && !/\s/.test(ch)) missing++;
      if (prev !== null) x += (kern.get(prev * 0x200000 + cp) || 0) * s;
      if (x + adv * s > W - 8 && x > 8) { x = 8; lines++; }
      ops.push({ g: g, x: x, line: lines - 1 }); x += adv * s; prev = cp;
    });
    var H = Math.max(120, lines * lineH + 12), cs = getComputedStyle(document.documentElement);
    cv.style.height = H + 'px'; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    var c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = cs.getPropertyValue('--cell').trim() || '#f7f6fc'; c.fillRect(0, 0, W, H);
    c.fillStyle = cs.getPropertyValue('--ink').trim() || '#4b526b';
    ops.forEach(function (o) {
      if (!o.g || !hasArt(o.g)) return;
      var by = 6 + o.line * lineH + m.ascender * s;
      c.save(); c.translate(o.x, by); c.scale(s, -s); c.fill(pathOf(o.g.outline), 'nonzero'); c.restore();
    });
    if (!chars.length) { c.fillStyle = cs.getPropertyValue('--muted').trim() || '#888'; c.font = '13px sans-serif'; c.fillText('入力した文字が、このフォントの形で表示されます', 10, 30); }
    $('#cgDockNote').textContent = missing ? '※ このフォントに登録のない文字が ' + missing + ' 字あります（表示されません）' : '';
  }

  /* ---- 右パネル ---- */
  function renderPanel() {
    var el = $('#cgPanel'), p = P(); if (!p) { el.innerHTML = ''; return; }
    var key = V.sel;
    if (key === null || !p.glyphs[key]) {
      el.innerHTML = '<h3>独自グリフ</h3><p class="help">Unicodeに通常は登録されていない文字・記号・イラストなどを、フォントの中のグリフとして作ります。</p>' +
        '<p class="help">・「独自グリフを追加…」で名前を付けて追加（コードは自動／手動で私用領域PUAに割り当て、または割り当てなし）<br>' +
        '・グリフをクリックすると、名前・コードの変更、編集、複製、削除ができます<br>' +
        '・「入力パレット」で、クリックするだけでその文字を入力できます</p>' +
        '<div class="stack"><button class="primary" data-act="new">独自グリフを追加…</button></div>';
      return;
    }
    var g = p.glyphs[key], m = meta(p, key) || { name: '', note: '' }, un = isUn(p, key);
    var h = '<h3>' + esc(m.name || '名前なし') + '</h3>';
    h += '<div class="big cgbig">' + (hasArt(g) ? '<img alt="" src="' + thumb(key, g) + '">' : '<span class="help">まだ描かれていません</span>') + '</div>';
    h += '<div class="fld cgf">' +
      '<label class="wide"><span>名前</span><input type="text" data-k="name" maxlength="40" value="' + esc(m.name || '') + '"></label>' +
      '<label class="wide"><span>メモ</span><input type="text" data-k="note" maxlength="200" value="' + esc(m.note || '') + '"></label>' +
      '<label class="wide"><span>フォント内のグリフ名（半角英数・任意）</span><input type="text" data-k="ps" maxlength="40" placeholder="' + esc(psName(p, key) || (un ? '未設定' : 'uni' + hex(key))) + '" value="' + esc(m.ps || '') + '"></label>' +
      '<div class="wide cgcode"><span>文字コード</span><b>' + esc(codeText(p, key)) + '</b>' + '' + '</div>' +
      '<label><span>文字幅</span><input type="number" step="1" min="0" data-k="advance" value="' + g.advance + '"></label>' +
      '<div><span class="help">編集状態</span><br><b>' + ({ empty: '未着手', wip: '編集中', done: '完成' }[g.status] || '') + '</b></div></div>';
    h += '<div class="stack"><button class="primary" data-act="edit">ピクセルで編集</button><button class="primary" data-act="editv">ベクターで編集</button>' +
      '<button data-act="insert"' + (un ? ' disabled title="割り当てなしのグリフは文字として入力できません"' : '') + '>入力欄に入れる（入力パレット）</button>' +
      '<button data-act="assign">コードの割り当てを変更…</button><button data-act="dup">複製</button><button data-act="del" class="danger">削除…</button></div>';
    if (un) h += '<p class="help">このグリフは割り当てなしです。フォントには収録されますが、文字コードがないため、キーボード入力はできません（合字などで使います）。</p>';
    el.innerHTML = h;
  }
  function onPanelChange(e) {
    var t = e.target, k = t.dataset.k, p = P(), key = V.sel; if (!k || key === null || !p.glyphs[key]) return;
    var m = p.custom && p.custom[key]; if (!p.custom) p.custom = {}; if (!m) m = p.custom[key] = { name: '', note: '', un: false, created: Date.now(), updated: Date.now() };
    if (k === 'name') {
      var nm = cleanName(t.value);
      if (!nm) { A.toast('名前を入力してください', true); renderPanel(); return; }
      if (nameTaken(p, nm, key)) { A.toast('「' + nm + '」はほかの独自グリフですでに使われています', true); renderPanel(); return; }
      m.name = nm;
    } else if (k === 'note') m.note = cleanNote(t.value);
    else if (k === 'ps') {
      var ps = t.value.trim();
      if (ps && !validPs(ps)) { A.toast('フォント内のグリフ名は、英字で始まる半角英数と . _ だけで入力してください（例: sans_face）', true); renderPanel(); return; }
      if (ps && psTaken(p, ps, key)) { A.toast('「' + ps + '」はほかの独自グリフですでに使われています', true); renderPanel(); return; }
      m.ps = ps;
    }
    else if (k === 'advance') {
      var v = Number(t.value);
      if (t.value === '' || !isFinite(v) || v < 0 || v > 100000) { A.toast('文字幅に正しい数値（0以上）を入力してください', true); renderPanel(); return; }
      p.glyphs[key].advance = Math.round(v); V.thumbs.delete(key);
    }
    m.updated = Date.now(); A.markDirty(); A.reload(); refresh(true);
  }
  function onPanelClick(e) {
    var b = e.target.closest('[data-act]'); if (!b) return;
    var p = P(), key = V.sel, a = b.dataset.act;
    if (a === 'new') return addDialog();
    if (key === null || !p.glyphs[key]) return;
    if (a === 'edit') FS.PixelEditor.open(key);
    else if (a === 'editv') FS.VectorEditor.open(key);
    else if (a === 'insert') { if (!V.palette) setMode(true); insertChar(key); }
    else if (a === 'assign') assignDialog(key);
    else if (a === 'dup') {
      var r = duplicate(p, key); if (r.error) return A.toast(r.error, true);
      V.sel = r.key; A.markDirty(); A.reload(); refresh(true); scrollTo(r.key); A.toast('複製しました');
    } else if (a === 'del') {
      var nm = nameOf(p, key) || '名前なし';
      A.ask('独自グリフを削除', '「' + nm + '」（' + codeText(p, key) + '）を削除します。描画データも失われ、元に戻せません。', '削除する', true).then(function (ok) {
        if (!ok) return;
        var n = remove(p, key); V.sel = null; V.thumbs.delete(key);
        A.markDirty(); A.reload(); refresh(true);
        A.toast('「' + nm + '」を削除しました' + (n ? '（カーニング・合字・置換の参照 ' + n + '件も削除）' : ''));
      });
    }
  }
  function scrollTo(key) { var i = V.items.indexOf(key); if (i >= 0) V.grid.scrollToIndex(i); }

  /* ---- ダイアログ ---- */
  function modeFields(def, curCode) {
    return '<fieldset class="cgmode"><legend>文字コードの割り当て</legend>' +
      '<label class="cgopt"><input type="radio" name="mode" value="auto"' + (def === 'auto' ? ' checked' : '') + '> 自動（空いているPUAのコードを順番に割り当て）</label>' +
      '<label class="cgopt"><input type="radio" name="mode" value="manual"' + (def === 'manual' ? ' checked' : '') + '> 手動で指定 <input type="text" name="code" placeholder="例: E000 または U+E000" value="' + esc(curCode || '') + '" maxlength="9"></label>' +
      '<label class="cgopt"><input type="radio" name="mode" value="none"' + (def === 'none' ? ' checked' : '') + '> 割り当てなし（文字コードを持たないグリフ。合字などで使う）</label>' +
      '</fieldset>';
  }
  function readMode(f) { var r = f.querySelector('input[name=mode]:checked'); return { mode: r ? r.value : 'auto', code: f.code ? f.code.value : '' }; }
  function addDialog() {
    var p = P(), next = autoCp(p);
    A.dialog({
      title: '独自グリフを追加', ok: '追加',
      body: '<label><span>名前（必須・ほかと重複できません）</span><input type="text" name="name" maxlength="40" placeholder="例: サンズの顔"></label>' +
        modeFields('auto', '') + '<p class="help">自動の場合の次のコード: ' + (next === null ? 'なし' : 'U+' + hex(next)) + '</p>' +
        '<label><span>文字幅</span><select name="wide"><option value="1">全角（1em）</option><option value="0">半角（0.6em）</option></select></label>' +
        '<label><span>フォント内のグリフ名（半角英数・任意。TTFのpostテーブルに入ります）</span><input type="text" name="ps" maxlength="40" placeholder="例: sans_face"></label>' +
        '<label><span>メモ（任意）</span><input type="text" name="note" maxlength="200"></label>',
      collect: function (f) {
        var o = readMode(f); o.name = f.name.value; o.wide = f.wide.value === '1'; o.note = f.note.value; o.ps = f.ps.value;
        var r = create(p, o); if (r.error) return { error: r.error };
        return { key: r.key };
      }
    }).then(function (v) {
      if (!v) return;
      V.sel = v.key; V.filter = 'all'; V.query = ''; $('#cgSearch').value = '';
      A.markDirty(); A.reload(); refresh(false); scrollTo(v.key);
      A.toast('「' + nameOf(p, v.key) + '」を追加しました（' + codeText(p, v.key) + '）。「ピクセルで編集」または「ベクターで編集」で描いてください');
    });
  }
  function assignDialog(key) {
    var p = P(), un = isUn(p, key);
    A.dialog({
      title: 'コードの割り当てを変更', ok: '変更',
      body: '<p class="help">「' + esc(nameOf(p, key) || '名前なし') + '」の現在のコード: ' + esc(codeText(p, key)) + '。描画データはそのままで、コードだけが変わります（カーニング・合字・置換の参照も付け替えます）。</p>' +
        modeFields(un ? 'none' : 'manual', un ? '' : hex(key)),
      collect: function (f) {
        var o = readMode(f), r = reassign(p, key, o); return r.error ? { error: r.error } : { key: r.key };
      }
    }).then(function (v) {
      if (!v) return;
      V.thumbs.delete(key); V.sel = v.key; A.markDirty(); A.reload(); refresh(true); scrollTo(v.key);
      A.toast('コードの割り当てを変更しました（' + codeText(p, v.key) + '）');
    });
  }
  function saveCsv() {
    var p = P(); if (!list(p).length) { A.toast('独自グリフがありません', true); return; }
    var b = new Blob([csv(p)], { type: 'text/csv;charset=utf-8' }), a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = String(p.name || 'font').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 60) + '_custom-glyphs.csv';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  function init(app) { A = app; }
})();

/* ============================================================
 * ===== ファイル: app.js (元 fontstudio-app.js) =====
 * ============================================================ */
;/* Font Studio — app.js : 画面・プロジェクト管理・グリフ一覧・設定（Phase 1） */
(function () {
  'use strict';
  var FS = window.FS;
  var esc = FS.esc, hex = FS.hex;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var LIMIT = 20000;
  var STATUS_LABEL = { empty: '未着手', wip: '編集中', done: '完成' };

  var S = {
    project: null, view: 'home', dbOk: true,
    cat: 'upper', filter: 'all', query: '', sel: new Set(), anchor: null, selectMode: false,
    items: [], regCache: null, thumbs: new Map(), save: 'saved', savedAt: null, dirty: false
  };
  var grid;

  /* ================= 共通 ================= */
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 無視 */ } }

  function toast(msg, isErr) {
    var d = document.createElement('div');
    d.className = 'toast' + (isErr ? ' err' : ''); d.textContent = msg;
    $('#toasts').appendChild(d);
    setTimeout(function () { d.remove(); }, isErr ? 5500 : 2600);
  }

  function dialog(o) {
    return new Promise(function (resolve) {
      var d = $('#dlg');
      d.innerHTML = '<form><h2>' + esc(o.title) + '</h2><div class="dbody">' + (o.body || '') + '</div>' +
        '<p class="derr" hidden></p><div class="dbtns">' +
        (o.cancel === false ? '' : '<button type="button" data-c="1">' + esc(o.cancel || 'キャンセル') + '</button>') +
        '<button type="submit" class="' + (o.danger ? 'danger' : 'primary') + '">' + esc(o.ok || 'OK') + '</button></div></form>';
      var f = d.querySelector('form'), err = d.querySelector('.derr'), done = false;
      function finish(v) { if (done) return; done = true; if (d.open) d.close(); resolve(v); }
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        var v = true;
        if (o.collect) {
          v = o.collect(f);
          if (v && v.error) { err.textContent = v.error; err.hidden = false; return; }
        }
        finish(v);
      });
      var cb = f.querySelector('[data-c]');
      if (cb) cb.addEventListener('click', function () { finish(null); });
      d.oncancel = function () { finish(null); };
      d.onclose = function () { finish(null); };
      d.showModal();
      var first = f.querySelector('input,textarea,select');
      if (first) first.focus();
    });
  }
  function ask(title, msg, ok, danger) {
    return dialog({ title: title, body: '<p>' + esc(msg) + '</p>', ok: ok || 'OK', danger: danger }).then(function (v) { return !!v; });
  }

  function download(name, text, type) {
    var b = new Blob([text], { type: type || 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  function safeName(s) { return String(s || 'project').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 60) || 'project'; }
  function fmtDate(t) {
    var d = new Date(t);
    function z(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '/' + z(d.getMonth() + 1) + '/' + z(d.getDate()) + ' ' + z(d.getHours()) + ':' + z(d.getMinutes());
  }

  /* ================= 保存 ================= */
  var saveTimer = 0, saving = false, again = false;

  function setSave(state, extra) {
    S.save = state;
    var el = $('#saveState');
    var t = '', c = 'savestate';
    if (!S.project) t = '';
    else if (state === 'saving') t = '保存中…';
    else if (state === 'dirty') { t = '未保存の変更'; c += ' dirty'; }
    else if (state === 'error') { t = '保存エラー'; c += ' err'; el.title = extra || ''; }
    else if (S.savedAt) { t = '保存済み ' + new Date(S.savedAt).toLocaleTimeString('ja-JP'); c += ' ok'; }
    el.textContent = t; el.className = c;
    renderStatus();
  }

  function markDirty() {
    var P = S.project; if (!P) return;
    P.updated = Date.now(); S.dirty = true;
    setSave('dirty');
    if (saving) again = true;
    if (P.settings.autosave) { clearTimeout(saveTimer); saveTimer = setTimeout(function () { saveNow(); }, 700); }
  }

  function saveNow(manual) {
    var P = S.project;
    if (!P) return Promise.resolve();
    clearTimeout(saveTimer);
    if (saving) { again = true; return Promise.resolve(); }
    saving = true; setSave('saving');
    return FS.store.put(P).then(function () {
      S.dirty = false; S.savedAt = Date.now(); S.dbOk = true;
      $('#banner').hidden = true;
      if (!again) setSave('saved');
      if (manual) toast('保存しました');
    }).catch(function (e) {
      S.dbOk = false;
      setSave('error', e && e.message);
      showBanner('ブラウザ内に保存できません。「設定」からJSONで保存してください。（' + (e && e.message || '不明なエラー') + '）');
      if (manual) toast('保存できませんでした: ' + (e && e.message), true);
    }).then(function () {
      saving = false;
      if (again) { again = false; return saveNow(); }
    });
  }
  function showBanner(t) { var b = $('#banner'); b.textContent = t; b.hidden = false; }

  /* ================= テーマ ================= */
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    $('#btnTheme').textContent = t === 'dark' ? 'ライトにする' : 'ダークにする';
  }
  function initTheme() {
    var t = lsGet('fs-theme');
    t = (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
    applyTheme(t);
  }

  /* ================= 画面切り替え ================= */
  function updateTabs() {
    document.querySelectorAll('#tabs button').forEach(function (b) {
      var v = b.dataset.view;
      if (v === 'glyphs' || v === 'custom' || v === 'settings' || v === 'editor' || v === 'vector' || v === 'image' || v === 'zip' || v === 'preview' || v === 'export' || v === 'emoji' || v === 'imgexport') b.disabled = !S.project;
      b.setAttribute('aria-current', v === S.view ? 'page' : 'false');
    });
    $('#projName').textContent = S.project ? S.project.name : '';
  }
  function switchView(v) {
    if ((v === 'glyphs' || v === 'custom' || v === 'settings' || v === 'editor' || v === 'vector' || v === 'image' || v === 'zip' || v === 'preview' || v === 'export' || v === 'emoji' || v === 'imgexport') && !S.project) v = 'home';
    if (S.view === 'editor' && v !== 'editor') FS.PixelEditor.hide();
    if (S.view === 'vector' && v !== 'vector') FS.VectorEditor.hide();
    if (S.view === 'export' && v !== 'export') FS.Export.hide();
    S.view = v; lsSet('fs-view', v);
    document.querySelectorAll('.view').forEach(function (e) { e.classList.toggle('on', e.id === 'v-' + v); });
    updateTabs();
    if (v === 'home') renderHome();
    else if (v === 'glyphs') refreshGlyphs(false);
    else if (v === 'settings') renderSettings();
    else if (v === 'custom') FS.Custom.show();
    else if (v === 'editor') FS.PixelEditor.show();
    else if (v === 'vector') FS.VectorEditor.show();
    else if (v === 'image') FS.ImageImport.show();
    else if (v === 'zip') FS.ZipImport.show();
    else if (v === 'preview') FS.Preview.show();
    else if (v === 'export') FS.Export.show();
    else if (v === 'emoji') FS.ColorEmoji.show();
    else if (v === 'imgexport') FS.ImageExport.show();
    renderStatus();
  }

  function renderStatus() {
    var P = S.project;
    if (!P) { $('#stLeft').textContent = 'プロジェクトを開いていません'; $('#stRight').textContent = ''; return; }
    var n = Object.keys(P.glyphs).length;
    $('#stLeft').textContent = '登録 ' + n.toLocaleString() + '字' + (S.view === 'glyphs' ? ' ／ 選択 ' + S.sel.size.toLocaleString() + '字' : '');
    $('#stRight').textContent = P.metrics.upm + ' units/em ／ ' + (P.settings.autosave ? '自動保存オン' : '自動保存オフ');
  }

  /* ================= ホーム ================= */
  function listProjects() {
    return FS.store.list().then(function (l) { S.dbOk = true; return l; }).catch(function (e) {
      S.dbOk = false;
      showBanner('ブラウザ内の保存領域を開けません。作業内容は保存されません。JSONで保存してください。（' + (e && e.message) + '）');
      var P = S.project;
      return P ? [{ id: P.id, name: P.name, author: P.author, updated: P.updated, count: Object.keys(P.glyphs).length }] : [];
    });
  }

  function renderHome() {
    listProjects().then(function (list) {
      var el = $('#projList');
      if (!list.length) {
        el.innerHTML = '<div class="empty">まだプロジェクトがありません。「新規プロジェクト」から始めてください。</div>';
        return;
      }
      el.innerHTML = list.map(function (p) {
        var cur = S.project && S.project.id === p.id;
        return '<article class="pcard' + (cur ? ' cur' : '') + '" data-id="' + esc(p.id) + '">' +
          '<h2>' + esc(p.name) + '</h2>' +
          '<div class="meta">' + (p.author ? '作者: ' + esc(p.author) + '<br>' : '') +
          '登録グリフ ' + p.count.toLocaleString() + '字<br>更新 ' + fmtDate(p.updated) + (cur ? '（開いています）' : '') + '</div>' +
          '<div class="acts"><button class="primary" data-act="open">開く</button>' +
          '<button data-act="dup">複製</button><button data-act="json">JSON保存</button>' +
          '<button data-act="del">削除</button></div></article>';
      }).join('');
    });
  }

  function createProject() {
    dialog({
      title: '新規プロジェクト', ok: '作成',
      body: '<label><span>フォント名</span><input type="text" name="name" maxlength="60" required></label>' +
        '<label><span>作者名（あとで変更できます）</span><input type="text" name="author" maxlength="60"></label>' +
        '<label><span>最初に登録する文字</span><select name="init">' +
        '<option value="basic">英数字と記号</option><option value="kana">英数字・記号・ひらがな・カタカナ</option>' +
        '<option value="none">なし（必要な文字を自分で追加）</option></select></label>',
      collect: function (f) {
        var name = f.name.value.trim();
        if (!name) return { error: 'フォント名を入力してください' };
        return { name: name, author: f.author.value.trim(), init: f.init.value };
      }
    }).then(function (v) {
      if (!v) return;
      var P = FS.store.newProject(v.name, v.author);
      var ids = v.init === 'none' ? [] : ['upper', 'lower', 'digit', 'symbol'].concat(v.init === 'kana' ? ['hira', 'kata'] : []);
      ids.forEach(function (id) { FS.Cats.byId(id).cps.forEach(function (cp) { P.glyphs[cp] = FS.store.makeGlyph(cp, P.metrics); }); });
      return FS.store.put(P).catch(function (e) {
        S.dbOk = false; showBanner('ブラウザ内に保存できません。JSONで保存してください。（' + (e && e.message) + '）');
      }).then(function () { setProject(P); S.cat = 'upper'; switchView('glyphs'); toast('「' + P.name + '」を作成しました'); });
    });
  }

  function setProject(P) {
    S.project = P; S.sel = new Set(); S.anchor = null; S.regCache = null; S.dirty = false;
    S.thumbs.clear(); FS.PixelEditor.reset(); FS.VectorEditor.reset(); FS.Preview.reset(); if (FS.ColorEmoji) FS.ColorEmoji.reset(); if (FS.Custom) FS.Custom.reset();
    S.query = ''; $('#gSearch').value = '';
    S.savedAt = P.updated; lsSet('fs-last', P.id);
    setSave('saved');
  }

  function openProject(id) {
    if (S.project && S.project.id === id) { switchView('glyphs'); return; }
    var go = S.dirty ? saveNow() : Promise.resolve();
    go.then(function () { return FS.store.get(id); }).then(function (P) {
      if (!P) { toast('プロジェクトが見つかりません', true); renderHome(); return; }
      setProject(P); S.cat = 'upper'; switchView('glyphs');
    }).catch(function (e) { toast('開けませんでした: ' + (e && e.message), true); });
  }

  function exportProject(id) {
    var src = (S.project && S.project.id === id) ? Promise.resolve(S.project) : FS.store.get(id);
    src.then(function (P) {
      if (!P) throw new Error('プロジェクトが見つかりません');
      download(safeName(P.name) + '.fontstudio.json', FS.store.toJSON(P));
      toast('JSONを書き出しました');
    }).catch(function (e) { toast('書き出せませんでした: ' + (e && e.message), true); });
  }

  function deleteProject(id, name) {
    ask('プロジェクトを削除', '「' + name + '」を削除します。元に戻せません。必要ならJSON保存してから削除してください。', '削除する', true).then(function (ok) {
      if (!ok) return;
      return FS.store.remove(id).then(function () {
        if (S.project && S.project.id === id) { S.project = null; clearTimeout(saveTimer); lsSet('fs-last', ''); setSave('saved'); }
        toast('削除しました'); updateTabs(); renderHome(); renderStatus();
      }).catch(function (e) { toast('削除できませんでした: ' + (e && e.message), true); });
    });
  }

  /* ================= グリフ一覧 ================= */
  function sortedReg() {
    if (!S.regCache) S.regCache = Object.keys(S.project.glyphs).map(Number).sort(function (a, b) { return a - b; });
    return S.regCache;
  }

  function parseCodes(text, bare) {
    var cps = [], bad = [];
    var re = bare
      ? /^(?:u\+|0x)?([0-9a-f]{1,6})(?:[-~–](?:u\+|0x)?([0-9a-f]{1,6}))?$/i
      : /^(?:u\+|0x)([0-9a-f]{1,6})(?:[-~–](?:u\+|0x)?([0-9a-f]{1,6}))?$/i;
    text.split(/[\s,、]+/).filter(Boolean).forEach(function (t) {
      var m = re.exec(t);
      if (!m) { bad.push(t); return; }
      var a = parseInt(m[1], 16), b = m[2] ? parseInt(m[2], 16) : a;
      if (b < a) { var x = a; a = b; b = x; }
      if (b - a > LIMIT) { bad.push(t); return; }
      for (var c = a; c <= b && cps.length <= LIMIT; c++) if (FS.validCp(c)) cps.push(c);
    });
    return { cps: Array.from(new Set(cps)), bad: bad };
  }
  function parseChars(text) {
    var seen = new Set(), out = [];
    Array.from(text).forEach(function (ch) {
      if (/\s/.test(ch)) return;
      var cp = ch.codePointAt(0);
      if (FS.validCp(cp) && !seen.has(cp)) { seen.add(cp); out.push(cp); }
    });
    return out;
  }

  function computeItems() {
    var P = S.project, q = S.query.trim(), items, note;
    if (q) {
      if (/^(u\+|0x)/i.test(q)) {
        var r = parseCodes(q, false);
        items = r.cps; note = r.bad.length ? 'コードを読み取れません: ' + r.bad.join(' ') : '';
      } else {
        items = parseChars(q); note = '';
        FS.Custom.list(P).forEach(function (k) { if (FS.Custom.nameOf(P, k).toLowerCase().indexOf(q.toLowerCase()) >= 0 && items.indexOf(k) < 0) items.push(k); }); /* 独自グリフは名前でも探せる */
      }
      note = '検索結果 ' + items.length.toLocaleString() + '字' + (note ? '（' + note + '）' : '');
      if (items.length > LIMIT) { items = items.slice(0, LIMIT); note += ' ※先頭' + LIMIT + '字のみ表示'; }
    } else if (S.cat === 'reg') {
      items = sortedReg().slice(); note = '登録済みのグリフ（すべて）';
    } else if (S.cat === 'custom') {
      items = FS.Custom.list(P); note = '独自グリフ（PUAに割り当てたものと、割り当てなしのもの）。追加・名前・コードの管理は「独自グリフ」画面で行えます';
    } else if (S.cat === 'other') {
      items = sortedReg().filter(function (cp) { return FS.Cats.of(cp) === 'other' && !FS.Custom.isCustom(P, cp); });
      note = 'その他のUnicode文字（上のカテゴリーに入らない登録済み文字）。「文字を追加…」で任意の文字を登録できます';
    } else {
      var c = FS.Cats.byId(S.cat); items = c.cps.slice(); note = c.name;
    }
    if (S.filter === 'reg') items = items.filter(function (cp) { return P.glyphs[cp]; });
    else if (S.filter === 'unreg') items = items.filter(function (cp) { return !P.glyphs[cp]; });
    S.noteText = note;
    return items;
  }

  function openEditor(cp) {
    var g = S.project.glyphs[cp], kind = g && g.mode === 'vector' ? 'vector' : g && g.mode === 'pixel' ? 'pixel' : (lsGet('fs-edkind') || 'pixel');
    (kind === 'vector' ? FS.VectorEditor : FS.PixelEditor).open(cp);
  }
  function thumb(cp, g) {
    var u = S.thumbs.get(cp);
    if (!u) { u = FS.thumbURL(g, S.project.metrics); S.thumbs.set(cp, u); }
    return u;
  }
  function cellHTML(cp, x, y) {
    var g = S.project.glyphs[cp];
    var cls = 'cell' + (g ? ' reg' : '') + (S.sel.has(cp) ? ' sel' : '');
    var cu = g && FS.Custom.isCustom(S.project, cp), cun = cu && FS.Custom.isUn(S.project, cp), cnm = cu ? FS.Custom.nameOf(S.project, cp) : '';
    return '<div class="' + cls + '" data-cp="' + cp + '" style="transform:translate(' + x + 'px,' + y + 'px)" role="option" aria-selected="' + S.sel.has(cp) +
      '" title="' + (cnm ? esc(cnm) + '　' : '') + (cun ? '未割り当て' : 'U+' + hex(cp)) + (g ? '（' + STATUS_LABEL[g.status] + '）' : '（未登録）') + '">' +
      (g && g.outline && g.outline.length
        ? '<img class="ch art" alt="" src="' + thumb(cp, g) + '">'
        : '<span class="ch">' + esc(String.fromCodePoint(cp)) + '</span>') + '<span class="cd">' + (cun ? '未割当' : hex(cp)) + '</span>' +
      (g ? '<i class="dot s-' + g.status + '"></i>' : '') + '</div>';
  }

  function renderCats() {
    var P = S.project, counts = {}, total = 0, other = 0, cust = 0;
    Object.keys(P.glyphs).forEach(function (k) {
      var id = FS.Cats.of(+k); total++;
      if (FS.Custom.isCustom(P, +k)) cust++;
      else if (id === 'other') other++; else counts[id] = (counts[id] || 0) + 1;
    });
    function btn(id, name, cnt) {
      return '<button data-cat="' + id + '" aria-current="' + (!S.query && S.cat === id) + '"><span>' + esc(name) +
        '</span><span class="cnt">' + cnt + '</span></button>';
    }
    var h = btn('reg', '登録済み（すべて）', total.toLocaleString()) + '<hr>';
    FS.Cats.list.forEach(function (c) { h += btn(c.id, c.name, (counts[c.id] || 0).toLocaleString() + '/' + c.cps.length.toLocaleString()); });
    h += '<hr>' + btn('custom', '独自グリフ（PUA・割当なし）', cust.toLocaleString()) + btn('other', 'その他Unicode', other.toLocaleString());
    $('#cats').innerHTML = h;
  }

  function refreshGlyphs(keepScroll) {
    if (!S.project) return;
    renderCats();
    S.items = computeItems();
    var P = S.project, unreg = 0;
    S.items.forEach(function (cp) { if (!P.glyphs[cp]) unreg++; });
    var regN = S.items.length - unreg;
    $('#gNote').textContent = S.noteText + '：' + S.items.length.toLocaleString() + '字（登録 ' + regN.toLocaleString() + '字）';
    var b = $('#gAddCat');
    b.textContent = '表示中の未登録を追加（' + unreg.toLocaleString() + '字）';
    b.disabled = unreg === 0;
    $('#gSelAll').disabled = !S.items.length;
    grid.setItems(S.items, keepScroll);
    renderPanel(); renderStatus();
  }

  function addCps(cps) {
    var P = S.project, n = 0;
    cps.forEach(function (cp) {
      if (!P.glyphs[cp] && FS.validCp(cp)) { var g = P.glyphs[cp] = FS.store.makeGlyph(cp, P.metrics); FS.store.applyNewGrid(g, P.metrics, P.settings.newGrid); n++; }
    });
    if (n) { S.regCache = null; markDirty(); }
    return n;
  }
  function removeCps(cps) {
    var P = S.project, withData = cps.filter(function (cp) { return P.glyphs[cp] && P.glyphs[cp].mode; }).length;
    var targets = cps.filter(function (cp) { return P.glyphs[cp]; });
    if (!targets.length) return;
    var msg = targets.length.toLocaleString() + '字を登録から外します。' + (withData ? '（うち' + withData + '字には描画データがあり、失われます）' : '');
    ask('登録から外す', msg, '外す', true).then(function (ok) {
      if (!ok) return;
      targets.forEach(function (cp) { delete P.glyphs[cp]; S.thumbs.delete(cp); if (P.custom) delete P.custom[cp]; });
      S.regCache = null; markDirty(); refreshGlyphs(true);
      toast(targets.length.toLocaleString() + '字を外しました');
    });
  }
  function addAndRefresh(cps, label) {
    var n = addCps(cps);
    refreshGlyphs(true);
    toast(n ? (label || '') + n.toLocaleString() + '字を登録しました' : '追加できる新しい文字はありません');
  }

  function selectCp(cp, o) {
    if (o.shift && S.anchor !== null) {
      var a = S.items.indexOf(S.anchor), b = S.items.indexOf(cp);
      if (a >= 0 && b >= 0) {
        if (!o.toggle) S.sel = new Set();
        for (var i = Math.min(a, b); i <= Math.max(a, b); i++) S.sel.add(S.items[i]);
        return afterSelect();
      }
    }
    if (o.toggle) { if (S.sel.has(cp)) S.sel.delete(cp); else S.sel.add(cp); }
    else S.sel = new Set([cp]);
    S.anchor = cp; afterSelect();
  }
  function afterSelect() { grid.invalidate(); renderPanel(); renderStatus(); }

  /* ---- 右パネル（グリフの設定） ---- */
  var FIELDS = [
    ['advance', '文字幅', 0], ['height', '高さ', 0], ['lsb', '左サイドベアリング', null],
    ['rsb', '右サイドベアリング', null], ['baseline', 'ベースラインのずれ', null]
  ];
  function renderPanel() {
    var el = $('#gPanel'), P = S.project;
    if (!P) { el.innerHTML = ''; return; }
    var sel = Array.from(S.sel);
    if (!sel.length) {
      el.innerHTML = '<h3>グリフの設定</h3><p class="help">一覧から文字を選ぶと、文字幅・高さ・サイドベアリングなどを設定できます。' +
        'Shift+クリックで範囲選択、Ctrl+クリック（または「選択モード」）で複数選択、Ctrl+Aで表示中をすべて選択します。' +
        '複数選んだときは、まとめて同じ値に変更されます。</p>';
      return;
    }
    var regs = sel.filter(function (cp) { return P.glyphs[cp]; });
    var unreg = sel.length - regs.length;
    var cu1 = sel.length === 1 && P.glyphs[sel[0]] && FS.Custom.isCustom(P, sel[0]);
    var h = '<h3>' + (sel.length === 1 ? (cu1 ? esc(FS.Custom.nameOf(P, sel[0]) || '独自グリフ') + '　' + FS.Custom.codeText(P, sel[0]) : 'U+' + hex(sel[0])) : sel.length.toLocaleString() + '字を選択中') + '</h3>';
    h += '<div class="big">' + (sel.length === 1 ? (cu1 ? (P.glyphs[sel[0]].outline && P.glyphs[sel[0]].outline.length ? '<img alt="" class="cgimg" src="' + thumb(sel[0], P.glyphs[sel[0]]) + '">' : '<span style="font-size:14px">独自グリフ（未描画）</span>') : esc(String.fromCodePoint(sel[0]))) : '<span style="font-size:20px">' + sel.length.toLocaleString() + '字</span>') + '</div>';
    if (regs.length) {
      h += '<div class="fld">';
      FIELDS.forEach(function (f) {
        var vals = regs.map(function (cp) { return P.glyphs[cp][f[0]]; });
        var same = vals.every(function (v) { return v === vals[0]; });
        h += '<label><span>' + f[1] + '</span><input type="number" step="1" data-k="' + f[0] + '" value="' + (same ? vals[0] : '') + '"' + (same ? '' : ' placeholder="混在"') + '></label>';
      });
      var st = regs.map(function (cp) { return P.glyphs[cp].status; });
      var sameSt = st.every(function (v) { return v === st[0]; });
      h += '<label><span>編集状態</span><select data-k="status">' + (sameSt ? '' : '<option value="" selected>混在</option>') +
        Object.keys(STATUS_LABEL).map(function (k) { return '<option value="' + k + '"' + (sameSt && st[0] === k ? ' selected' : '') + '>' + STATUS_LABEL[k] + '</option>'; }).join('') + '</select></label></div>';
      var modes = regs.filter(function (cp) { return P.glyphs[cp].mode; }).length;
      h += '<p class="help">単位は units（1em = ' + P.metrics.upm + '）。描画データ: ' + (modes ? modes + '字あり' : 'まだありません') + '</p>';
    }
    var undrawn = regs.filter(function (cp) { return !P.glyphs[cp].mode; }).length;
    if (unreg || undrawn) h += '<p class="help">追加時のキャンバス: ' + esc(newGridText(P.settings.newGrid)) + '</p>';
    h += '<div class="stack">';
    if (unreg || undrawn) h += '<button data-act="newgrid">追加時のキャンバスを決める…</button>';
    if (sel.length === 1) h += '<button class="primary" data-act="edit">ピクセルで編集</button><button class="primary" data-act="editv">ベクターで編集</button>';
    if (cu1) h += '<button data-act="custom">独自グリフの管理を開く</button>';
    if (unreg) h += '<button class="primary" data-act="register">選択を登録する（' + unreg.toLocaleString() + '字）</button>';
    var npx = regs.filter(function (cp) { return FS.pixel.isPixelGlyph(P.glyphs[cp]); }).length;
    if (npx) h += '<button data-act="gridbulk">グリッドを一括変更（' + npx.toLocaleString() + '字）</button>';
    if (regs.length) h += '<button data-act="unregister">登録から外す（' + regs.length.toLocaleString() + '字）</button>';
    h += '<button data-act="clearsel">選択を解除</button></div>';
    el.innerHTML = h;
  }

  function onPanelChange(e) {
    var t = e.target, k = t.dataset.k, P = S.project;
    if (!k || !P) return;
    var regs = Array.from(S.sel).filter(function (cp) { return P.glyphs[cp]; });
    if (!regs.length) return;
    if (k === 'status') {
      if (!t.value) return;
      regs.forEach(function (cp) { P.glyphs[cp].status = t.value; });
    } else {
      var v = Number(t.value), def = FIELDS.filter(function (f) { return f[0] === k; })[0];
      if (t.value === '' || !isFinite(v) || Math.abs(v) > 100000 || (def[2] === 0 && v < 0)) {
        toast(def[1] + 'に正しい数値を入力してください' + (def[2] === 0 ? '（0以上）' : ''), true);
        renderPanel(); return;
      }
      v = Math.round(v);
      regs.forEach(function (cp) { P.glyphs[cp][k] = v; });
    }
    markDirty(); renderPanel(); grid.invalidate();
  }
  function onPanelClick(e) {
    var b = e.target.closest('[data-act]'); if (!b) return;
    var P = S.project, sel = Array.from(S.sel);
    if (b.dataset.act === 'edit') FS.PixelEditor.open(sel[0]);
    else if (b.dataset.act === 'editv') FS.VectorEditor.open(sel[0]);
    else if (b.dataset.act === 'custom') { FS.Custom.focus(sel[0]); switchView('custom'); }
    else if (b.dataset.act === 'register') { addAndRefresh(sel.filter(function (cp) { return !P.glyphs[cp]; })); }
    else if (b.dataset.act === 'unregister') removeCps(sel);
    else if (b.dataset.act === 'gridbulk') bulkGridDialog('sel');
    else if (b.dataset.act === 'newgrid') newGridDialog();
    else if (b.dataset.act === 'clearsel') { S.sel = new Set(); S.anchor = null; afterSelect(); }
  }

  /* ---- 追加するグリフのキャンバス設定 ---- */
  function newGridText(ng) {
    if (!ng) return '指定なし（文字幅に合わせる・高さ20ドット）';
    return (ng.w ? '幅' + ng.w : '幅は自動') + ' × 高さ' + ng.h + 'ドット' + (ng.unit ? '（1ドット=' + ng.unit + ' units）' : '');
  }
  function newGridDialog() {
    var P = S.project; if (!P) return;
    var ng = P.settings.newGrid, d = $('#dlg');
    var targets = Array.from(S.sel).filter(function (cp) { return P.glyphs[cp] && !P.glyphs[cp].mode; });
    function v(x) { return x === null || x === undefined ? '' : x; }
    function field(name, label, val, ph) { return '<label><span>' + label + '</span><input type="number" name="' + name + '" step="1" value="' + v(val) + '" placeholder="' + ph + '"></label>'; }
    function read(f) {
      if (!f.on.checked) return { ng: null };
      var bad = '';
      [['h', 1, 128, '高さ'], ['w', 1, 128, '幅'], ['base', 0, 128, 'ベースライン'], ['unit', 1, 2000, '1ドットの大きさ']].forEach(function (a) {
        var el = f[a[0]], t = el.value.trim(), n = Number(t);
        if (el.validity.badInput || (t !== '' && (n !== Math.round(n) || n < a[1] || n > a[2]))) bad = bad || a[3] + 'は' + a[1] + '〜' + a[2] + 'の整数で指定してください';
      });
      if (bad) return { error: bad };
      if (!f.h.value.trim()) return { error: '高さを入力してください' };
      if (f.base.value.trim() && Number(f.base.value) > Number(f.h.value)) return { error: 'ベースラインは高さ以下にしてください' };
      return { ng: FS.store.cleanGrid({ h: f.h.value, w: f.w.value, base: f.base.value, unit: f.unit.value }) };
    }
    /* 全角（あ）と半角（A）のキャンバスの形を並べて表示する */
    function preview() {
      var f = d.querySelector('form'), cv = d.querySelector('#ngPv'), info = d.querySelector('#ngInfo'); if (!f || !cv) return;
      var r = read(f), x = cv.getContext('2d'), css = getComputedStyle(document.documentElement);
      x.clearRect(0, 0, cv.width, cv.height); info.textContent = '';
      if (!r.ng) return;
      var list = [['全角', FS.store.gridFor(0x3042, P.metrics, r.ng)], ['半角', FS.store.gridFor(0x41, P.metrics, r.ng)]];
      var c = Math.min(100 / r.ng.h, 120 / Math.max(list[0][1].w, list[1][1].w)), ox = 10;
      list.forEach(function (it) {
        var g = it[1], W = g.w * c, H = g.h * c, i;
        x.fillStyle = css.getPropertyValue('--cell').trim() || '#f4f4f4'; x.fillRect(ox, 6, W, H);
        x.strokeStyle = 'rgba(128,128,128,.45)'; x.lineWidth = c >= 3 ? 0.5 : 0.2; x.beginPath();
        for (i = 0; i <= g.w; i++) { x.moveTo(ox + i * c, 6); x.lineTo(ox + i * c, 6 + H); }
        for (i = 0; i <= g.h; i++) { x.moveTo(ox, 6 + i * c); x.lineTo(ox + W, 6 + i * c); }
        x.stroke();
        x.strokeStyle = '#e53935'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(ox, 6 + g.base * c); x.lineTo(ox + W, 6 + g.base * c); x.stroke();
        x.fillStyle = css.getPropertyValue('--ink').trim() || '#111'; x.font = '12px sans-serif'; x.fillText(it[0] + ' ' + g.w + '×' + g.h, ox, H + 22);
        ox += Math.max(W, 70) + 24;
      });
      info.textContent = '1ドット＝' + list[0][1].unit + ' units／赤い線はベースライン';
    }
    var pr = dialog({
      title: '追加するグリフのキャンバス', ok: '決定',
      body: '<label class="chk"><input type="checkbox" name="on" checked> ドット数と形を指定する（外すと今まで通り）</label>' +
        '<label><span>よく使う大きさ</span><select name="preset"><option value="">選んで入力欄に反映…</option>' + [8, 10, 12, 16, 24, 32, 48].map(function (n) { return '<option value="' + n + '">' + n + 'ドット（全角は正方形、半角は半分の幅）</option>'; }).join('') + '</select></label>' +
        '<div class="grid2">' + field('w', '幅（ドット）', ng && ng.w, '自動') + field('h', '高さ（ドット）', ng ? ng.h : 16, '') +
        field('base', 'ベースライン（上から何行目の下か）', ng && ng.base, '自動') + field('unit', '1ドットの大きさ（units）', ng && ng.unit, '自動') + '</div>' +
        '<p class="help">幅が空欄なら、全角は高さと同じ、半角は半分になります。幅を入力すると全部の文字がその幅になります。文字幅も「幅×1ドット」にそろいます。ピクセルエディター用の設定です。</p>' +
        (targets.length ? '<label class="chk"><input type="checkbox" name="sel" checked> 選択中の、まだ描いていない ' + targets.length.toLocaleString() + '字にも使う</label>' : '') +
        '<canvas id="ngPv" width="300" height="136" style="max-width:100%" aria-label="キャンバスの形のプレビュー"></canvas><p class="help" id="ngInfo"></p>',
      collect: function (f) {
        var r = read(f); if (r.error) return r;
        r.sel = !!(f.sel && f.sel.checked);
        return r;
      }
    });
    pr.then(function (res) {
      d.oninput = d.onchange = null;
      if (!res) return;
      P.settings.newGrid = res.ng;
      if (res.sel) targets.forEach(function (cp) {
        var g = P.glyphs[cp];
        if (res.ng) FS.store.applyNewGrid(g, P.metrics, res.ng);
        else { delete g.grid; g.advance = FS.store.makeGlyph(cp, P.metrics).advance; }
      });
      FS.PixelEditor.reset(); markDirty(); renderPanel();
      toast('追加時のキャンバス: ' + newGridText(res.ng));
    });
    d.oninput = d.onchange = function (e) {
      if (e.target.name === 'preset' && e.target.value) {
        var f = d.querySelector('form'); f.on.checked = true; f.h.value = e.target.value; f.w.value = f.base.value = f.unit.value = '';
      }
      preview();
    };
    preview();
  }

  /* ---- 一覧のツールバー ---- */
  function addTextDialog() {
    dialog({
      title: '文字を追加', ok: '追加',
      body: '<label><span>追加したい文字（貼り付け・入力。空白は無視されます）</span><textarea name="chars" placeholder="例: 亜唖娃 ★ éüñ"></textarea></label>' +
        '<label><span>コードポイント（16進。例: U+4E00-4E2F, 3042, 1F600）</span><input type="text" name="codes"></label>',
      collect: function (f) {
        var cps = parseChars(f.chars.value), r = parseCodes(f.codes.value, true);
        if (r.bad.length) return { error: 'コードを読み取れません: ' + r.bad.join(' ') };
        cps = Array.from(new Set(cps.concat(r.cps)));
        if (!cps.length) return { error: '追加する文字を入力してください' };
        if (cps.length > LIMIT) return { error: '一度に追加できるのは' + LIMIT.toLocaleString() + '字までです' };
        return { cps: cps };
      }
    }).then(function (v) { if (v) addAndRefresh(v.cps); });
  }

  function addVisible() {
    var P = S.project, cps = S.items.filter(function (cp) { return !P.glyphs[cp]; });
    if (!cps.length) return;
    if (cps.length > 1500) {
      ask('一括追加', cps.length.toLocaleString() + '字を登録します。よろしいですか？', '追加する').then(function (ok) { if (ok) addAndRefresh(cps); });
    } else addAndRefresh(cps);
  }

  function bindGlyphView() {
    grid = new FS.VGrid($('#gScroll'), cellHTML);
    $('#gScroll .vlayer').addEventListener('click', function (e) {
      var c = e.target.closest('.cell'); if (!c) return;
      selectCp(+c.dataset.cp, { shift: e.shiftKey, toggle: e.ctrlKey || e.metaKey || S.selectMode });
    });
    $('#gScroll .vlayer').addEventListener('dblclick', function (e) {
      var c = e.target.closest('.cell'); if (c) openEditor(+c.dataset.cp);
    });
    $('#cats').addEventListener('click', function (e) {
      var b = e.target.closest('[data-cat]'); if (!b) return;
      S.cat = b.dataset.cat; S.query = ''; $('#gSearch').value = ''; S.sel = new Set(); S.anchor = null;
      refreshGlyphs(false);
    });
    var st = 0;
    $('#gSearch').addEventListener('input', function (e) {
      clearTimeout(st);
      st = setTimeout(function () { S.query = e.target.value; S.sel = new Set(); S.anchor = null; refreshGlyphs(false); }, 160);
    });
    $('#gFilter').addEventListener('change', function (e) { S.filter = e.target.value; refreshGlyphs(false); });
    $('#gMode').addEventListener('click', function (e) {
      S.selectMode = !S.selectMode; e.currentTarget.setAttribute('aria-pressed', String(S.selectMode));
    });
    $('#gSelAll').addEventListener('click', selectAllVisible);
    $('#gAddText').addEventListener('click', addTextDialog);
    $('#gNewGrid').addEventListener('click', newGridDialog);
    $('#gAddCat').addEventListener('click', addVisible);
    $('#gPanel').addEventListener('change', onPanelChange);
    $('#gPanel').addEventListener('click', onPanelClick);
  }
  function selectAllVisible() {
    S.sel = new Set(S.items); S.anchor = S.items.length ? S.items[0] : null; afterSelect();
  }

  /* ================= 設定 ================= */
  function renderSettings() {
    var P = S.project, el = $('#settingsBody');
    if (!P) { el.innerHTML = '<div class="noproj">プロジェクトを開いてください。</div>'; return; }
    function t(f, label, v) { return '<label><span>' + label + '</span><input type="text" data-f="' + f + '" value="' + esc(v) + '"></label>'; }
    function n(f, label, v) { return '<label><span>' + label + '</span><input type="number" step="1" data-f="' + f + '" value="' + v + '"></label>'; }
    var m = P.metrics;
    el.innerHTML =
      '<h2>フォント情報</h2><div class="grid2">' + t('name', 'フォント名', P.name) + t('author', '作者名', P.author) +
      t('version', 'バージョン', P.version) + t('copyright', '著作権情報', P.copyright) + '</div>' +
      '<h2>ライセンス・改変・再配布条件のメモ</h2><label><textarea data-f="license" placeholder="例: SIL Open Font License 1.1 / 再配布可・改変可 など">' + esc(P.license) + '</textarea></label>' +
      '<h2>メトリクス（units）</h2><div class="grid2">' + n('metrics.upm', 'unitsPerEm（1emの分割数）', m.upm) +
      n('metrics.ascender', 'アセンダー', m.ascender) + n('metrics.descender', 'ディセンダー（負の値）', m.descender) +
      n('metrics.lineGap', 'ラインギャップ', m.lineGap) + n('metrics.xHeight', 'xハイト', m.xHeight) + n('metrics.capHeight', 'キャップハイト', m.capHeight) + '</div>' +
      '<p class="help">すでに登録した文字の幅・高さは、メトリクスを変えても自動では変わりません。行間・文字間隔・カーニング・合字は「プレビュー」タブで設定します。</p>' +
      extSettingsHTML(P) +
      '<h2>保存</h2><label class="inline"><input type="checkbox" data-f="settings.autosave"' + (P.settings.autosave ? ' checked' : '') + '> 変更を自動で保存する</label>' +
      '<div class="row" style="margin-top:10px"><button data-sact="save" class="primary">今すぐ保存</button><button data-sact="json">このプロジェクトをJSONで保存</button></div>';
  }

  /* ---- 出力用の詳細メトリクス・検証・一括調整 ---- */
  function extSettingsHTML(P) {
    var me = P.metricsExt, m = P.metrics, h = '<h2>出力用の詳細メトリクス（hhea・OS/2）</h2>' +
      '<label class="inline"><input type="checkbox" data-f="metricsExt.auto"' + (me.auto ? ' checked' : '') + '> 自動で決める（通常はこちら）</label>' +
      '<label class="inline"><input type="checkbox" data-f="metricsExt.useTypo"' + (me.useTypo ? ' checked' : '') + '> OS/2のタイポ値を優先する（USE_TYPO_METRICS）</label>';
    if (me.auto) {
      h += '<p class="help">自動: hhea・タイポの値はアセンダー ' + m.ascender + '／ディセンダー ' + m.descender + '／ラインギャップ ' + m.lineGap + '。Windows用の上下端は、字形がはみ出す場合は字形の範囲まで広げます。</p>';
    } else {
      var ex = FS.store.extMetrics(P, null);
      function nf(k, label) { var v = me[k] !== undefined ? me[k] : ex[k]; return '<label><span>' + label + '</span><input type="number" step="1" data-f="metricsExt.' + k + '" value="' + v + '"></label>'; }
      h += '<div class="grid2">' + nf('hheaAscent', 'hhea アセンダー') + nf('hheaDescent', 'hhea ディセンダー（負の値）') + nf('hheaLineGap', 'hhea ラインギャップ') +
        nf('typoAscent', 'タイポ アセンダー') + nf('typoDescent', 'タイポ ディセンダー（負の値）') + nf('typoLineGap', 'タイポ ラインギャップ') +
        nf('winAscent', 'Windows 上端（正の値）') + nf('winDescent', 'Windows 下端（正の値）') + '</div>';
    }
    h += '<h2>字形の範囲の検証</h2><div class="row"><button data-sact="extents">字形がアセンダー・ディセンダーからはみ出していないか調べる</button></div><div id="extentsOut" class="help"></div>' +
      '<h2>文字幅の一括調整</h2><div class="grid2"><label><span>文字幅に加える値（units。負で縮める）</span><input type="number" id="bulkAdv" value="0"></label>' +
      '<label><span>対象</span><select id="bulkScope"><option value="art">描画データのあるグリフ</option><option value="all">登録済みのすべてのグリフ</option></select></label></div>' +
      '<div class="row" style="margin-top:8px"><button data-sact="bulkadv">一括で変更する</button><button data-sact="bulkundo" id="bulkUndoBtn"' + (S.bulkUndo ? '' : ' disabled') + '>直前の一括変更を元に戻す</button></div>' +
      '<p class="help">文字を並べたときの全体の間隔を、まとめて広げたり縮めたりできます（絵の位置は変わらず、文字幅だけが変わります）。</p>' +
      '<h2>ピクセルグリッドの一括変更</h2>' + gridSummaryHTML() +
      '<div class="row" style="margin-top:8px"><button data-sact="bulkgrid">グリッドサイズを一括変更…</button><button data-sact="gridundo" id="gridUndoBtn"' + (S.gridUndo ? '' : ' disabled') + '>直前のグリッド一括変更を元に戻す</button></div>' +
      '<p class="help">ピクセルで描いたグリフの、幅・高さ・ベースライン位置・1ピクセルの大きさを、まとめて変更します。絵はベースラインを基準に位置を保ちます。</p>';
    return h;
  }
  function showExtents() {
    var P = S.project, out = [], any = false, ymax = -1e9, ymin = 1e9, m = P.metrics;
    Object.keys(P.glyphs).forEach(function (k) {
      var g = P.glyphs[k]; if (!g.outline || !g.outline.length) return;
      var bb = FS.vector.bbox(g.outline); if (!bb) return; any = true;
      if (bb.maxy > ymax) ymax = bb.maxy; if (bb.miny < ymin) ymin = bb.miny;
      if (bb.maxy > m.ascender + 0.5 || bb.miny < m.descender - 0.5) out.push(+k);
    });
    var el = document.getElementById('extentsOut');
    if (!any) { el.textContent = '描画データのあるグリフがありません。'; return; }
    el.innerHTML = '字形の範囲: 上端 ' + Math.round(ymax) + '／下端 ' + Math.round(ymin) + '（アセンダー ' + m.ascender + '／ディセンダー ' + m.descender + '）。' +
      (out.length ? '<br>はみ出している字: ' + out.length + '字　<span style="font-size:18px">' + esc(out.slice(0, 60).map(function (cp) { return String.fromCodePoint(cp); }).join(' ')) + (out.length > 60 ? ' …' : '') + '</span><br>はみ出しても書き出せますが、行がかさなったり、切れて表示されることがあります。' : '<br>すべてのグリフが範囲内です。');
  }
  function bulkAdvance() {
    var P = S.project, n = Math.round(Number(document.getElementById('bulkAdv').value)), scope = document.getElementById('bulkScope').value;
    if (!isFinite(n) || n === 0) { toast('加える値を0以外の整数で入力してください', true); return; }
    var targets = Object.keys(P.glyphs).map(function (k) { return P.glyphs[k]; }).filter(function (g) { return scope === 'all' || (g.outline && g.outline.length); });
    if (!targets.length) { toast('対象のグリフがありません', true); return; }
    ask('文字幅を一括変更', targets.length.toLocaleString() + '字の文字幅に ' + (n > 0 ? '+' : '') + n + ' units を加えます。', '変更する').then(function (ok) {
      if (!ok) return;
      S.bulkUndo = targets.map(function (g) { return [g.cp, g.advance]; });
      targets.forEach(function (g) { g.advance = Math.max(0, g.advance + n); });
      S.thumbs.clear(); FS.PixelEditor.reset(); FS.VectorEditor.reset(); markDirty(); renderSettings();
      toast(targets.length.toLocaleString() + '字の文字幅を変更しました');
    });
  }
  function bulkUndo() {
    var P = S.project; if (!S.bulkUndo) return;
    S.bulkUndo.forEach(function (e) { var g = P.glyphs[e[0]]; if (g) g.advance = e[1]; });
    S.bulkUndo = null; S.thumbs.clear(); FS.PixelEditor.reset(); FS.VectorEditor.reset(); markDirty(); renderSettings(); toast('元に戻しました');
  }
  /* ---- ピクセルグリッドの一括変更 ---- */
  function pixelCps(scope) {
    var P = S.project, src = scope === 'sel' ? Array.from(S.sel) : Object.keys(P.glyphs).map(Number);
    return src.filter(function (cp) { return FS.pixel.isPixelGlyph(P.glyphs[cp]); });
  }
  function gridSummaryHTML() {
    var P = S.project, cnt = {}, n = 0;
    pixelCps('all').forEach(function (cp) { var d = P.glyphs[cp].data, k = d.w + '×' + d.h + '（1px=' + d.unit + ' units）'; cnt[k] = (cnt[k] || 0) + 1; n++; });
    var keys = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; });
    if (!n) return '<p class="help">ピクセルで描いたグリフはまだありません。</p>';
    return '<p class="help">現在のグリッド（ピクセルのグリフ ' + n.toLocaleString() + '字）: ' + esc(keys.slice(0, 6).join('、')) + (keys.length > 6 ? ' ほか' + (keys.length - 6) + '種類' : '') + '</p>';
  }
  /* ダイアログの入力を読む。errorがあれば { error } を返す */
  function readGridForm(f) {
    function val(n, lo, hi, label) {
      var t = f[n].value.trim(); if (t === '') return { v: null };
      var v = Number(t);
      if (!isFinite(v) || v !== Math.round(v) || v < lo || v > hi) return { error: label + 'は' + lo + '〜' + hi + 'の整数で指定してください' };
      return { v: v };
    }
    var w = val('w', 1, 128, '幅'), h = val('h', 1, 128, '高さ'), b = val('b', 0, 128, 'ベースライン'), u = val('u', 1, 2000, '1ピクセルの大きさ');
    var bad = [w, h, b, u].filter(function (x) { return x.error; })[0];
    if (bad) return bad;
    if (h.v !== null && b.v !== null && b.v > h.v) return { error: 'ベースラインは0〜高さの整数で指定してください' };
    if (w.v === null && h.v === null && b.v === null && u.v === null && !f.fit.checked) return { error: '変更する項目を1つ以上入力してください' };
    return { scope: f.scope.value, o: { w: w.v, h: h.v, base: b.v, unit: u.v, ax: f.ax.value, fitAdvance: f.fit.checked } };
  }
  /* 実行前の確認用: 対象字数と、はみ出して消えるドット数 */
  function dryGrid(scope, o) {
    var P = S.project, cps = pixelCps(scope), gN = 0, dN = 0;
    cps.forEach(function (cp) { var r = FS.pixel.resizeData(P.glyphs[cp].data, o); if (r.clipped) { gN++; dN += r.clipped; } });
    return { n: cps.length, clippedG: gN, clippedD: dN };
  }
  function bulkGridDialog(scope) {
    var P = S.project; if (!P) return;
    if (!pixelCps('all').length) { toast('ピクセルで描いたグリフがありません', true); return; }
    var nsel = pixelCps('sel').length;
    if (scope === 'sel' && !nsel) scope = 'all';
    var warned = null, d = $('#dlg');
    function sigOf(f) { return ['scope', 'w', 'h', 'b', 'u', 'ax'].map(function (n) { return f[n].value; }).join('|') + f.fit.checked; }
    function preview() {
      var f = d.querySelector('form'), el = d.querySelector('#gridPrev'); if (!f || !el) return;
      var r = readGridForm(f);
      if (r.error) { el.textContent = ''; return; }
      var q = dryGrid(r.scope, r.o);
      el.textContent = q.n.toLocaleString() + '字を変更します。' + (q.clippedD ? q.clippedG.toLocaleString() + '字で、はみ出す ' + q.clippedD.toLocaleString() + 'ドットの絵が消えます。' : '消える絵はありません。');
      el.style.color = q.clippedD ? 'var(--bad)' : '';
    }
    var pr = dialog({
      title: 'ピクセルグリッドの一括変更', ok: '変更する',
      body: '<label><span>対象</span><select name="scope"><option value="all"' + (scope === 'all' ? ' selected' : '') + '>ピクセルで描いたすべてのグリフ（' + pixelCps('all').length.toLocaleString() + '字）</option>' +
        '<option value="sel"' + (scope === 'sel' ? ' selected' : '') + (nsel ? '' : ' disabled') + '>一覧で選択中のグリフ（' + nsel.toLocaleString() + '字）</option></select></label>' +
        '<div class="grid2"><label><span>幅（ピクセル数）</span><input type="text" name="w" inputmode="numeric" placeholder="変更しない"></label>' +
        '<label><span>高さ（ピクセル数）</span><input type="text" name="h" inputmode="numeric" placeholder="変更しない"></label>' +
        '<label><span>ベースライン（上から何行目の下か）</span><input type="text" name="b" inputmode="numeric" placeholder="変更しない"></label>' +
        '<label><span>1ピクセルの大きさ（units）</span><input type="text" name="u" inputmode="numeric" placeholder="変更しない"></label></div>' +
        '<label><span>幅を変えるときの絵の位置</span><select name="ax"><option value="left">左そろえ</option><option value="center">中央</option><option value="right">右そろえ</option></select></label>' +
        '<label class="chk"><input type="checkbox" name="fit"> 文字幅を「幅 × 1ピクセルの大きさ」にそろえる</label>' +
        '<p id="gridPrev" class="help" aria-live="polite"></p>' +
        '<p class="help">空欄の項目は、各グリフの今の値のまま変えません。縮めるとはみ出した部分の絵は消えますが、実行後に「元に戻す」で戻せます。</p>',
      collect: function (f) {
        var r = readGridForm(f); if (r.error) return r;
        var q = dryGrid(r.scope, r.o), sig = sigOf(f);
        if (q.clippedD && warned !== sig) {
          warned = sig;
          return { error: q.clippedG.toLocaleString() + '字で ' + q.clippedD.toLocaleString() + 'ドットの絵が消えます。よければ、もう一度「変更する」を押してください。' };
        }
        return r;
      }
    }).then(function (v) { d.oninput = d.onchange = null; if (v) bulkGridRun(v.scope, v.o); });
    d.oninput = d.onchange = function () { preview(); };
    preview();
    return pr;
  }
  function bulkGridRun(scope, o) {
    var P = S.project, cps = pixelCps(scope);
    if (!cps.length) { toast('対象のグリフがありません', true); return; }
    S.gridUndo = cps.map(function (cp) {
      var g = P.glyphs[cp];
      return { cp: cp, s: FS.store.clone({ data: g.data, outline: g.outline, advance: g.advance, lsb: g.lsb, rsb: g.rsb }) };
    });
    cps.forEach(function (cp) { FS.pixel.applyGrid(P.glyphs[cp], o); });
    afterBulkGrid(); toast(cps.length.toLocaleString() + '字のグリッドを変更しました（設定画面から元に戻せます）');
  }
  function bulkGridUndo() {
    var P = S.project; if (!S.gridUndo) return;
    S.gridUndo.forEach(function (e) { var g = P.glyphs[e.cp]; if (!g) return; var c = FS.store.clone(e.s); g.data = c.data; g.outline = c.outline; g.advance = c.advance; g.lsb = c.lsb; g.rsb = c.rsb; });
    S.gridUndo = null; afterBulkGrid(); toast('グリッドの一括変更を元に戻しました');
  }
  function afterBulkGrid() {
    S.thumbs.clear(); FS.PixelEditor.reset(); FS.VectorEditor.reset(); FS.Preview.reset(); if (FS.ColorEmoji) FS.ColorEmoji.reset();
    markDirty(); renderSettings(); if (grid) grid.invalidate(); renderPanel(); renderStatus();
  }
  function onSettingsChange(e) {
    var t = e.target, f = t.dataset.f, P = S.project;
    if (!f || !P) return;
    var parts = f.split('.'), obj = P, key = parts[parts.length - 1];
    if (parts.length === 2) obj = P[parts[0]];
    var val;
    if (t.type === 'checkbox') val = t.checked;
    else if (t.type === 'number') {
      val = Math.round(Number(t.value));
      var m = P.metrics, bad = '';
      if (t.value === '' || !isFinite(val)) bad = '数値を入力してください';
      else if (key === 'upm' && (val < 16 || val > 16384)) bad = 'unitsPerEmは16〜16384で指定してください';
      else if (key === 'ascender' && val <= m.descender) bad = 'アセンダーはディセンダーより大きくしてください';
      else if (key === 'descender' && (val > 0 || val >= m.ascender)) bad = 'ディセンダーは0以下で、アセンダーより小さくしてください';
      else if ((key === 'lineGap' || key === 'xHeight' || key === 'capHeight') && val < 0) bad = '0以上で指定してください';
      if (bad) { toast(bad, true); t.value = obj[key]; return; }
    } else {
      val = t.value;
      if (key === 'name') { val = val.trim(); if (!val) { toast('フォント名は空にできません', true); t.value = obj[key]; return; } }
    }
    obj[key] = val;
    if (key === 'name') updateTabs();
    if (key === 'auto' && parts[0] === 'metricsExt') renderSettings();
    if (parts[0] === 'metrics') S.thumbs.clear();
    markDirty(); renderStatus();
  }
  function onSettingsClick(e) {
    var b = e.target.closest('[data-sact]'); if (!b) return;
    if (b.dataset.sact === 'save') saveNow(true);
    else if (b.dataset.sact === 'json') exportProject(S.project.id);
    else if (b.dataset.sact === 'extents') showExtents();
    else if (b.dataset.sact === 'bulkadv') bulkAdvance();
    else if (b.dataset.sact === 'bulkundo') bulkUndo();
    else if (b.dataset.sact === 'bulkgrid') bulkGridDialog('all');
    else if (b.dataset.sact === 'gridundo') bulkGridUndo();
  }

  /* ================= キーボード ================= */
  function inField(t) { return t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName); }
  function onKey(e) {
    var mod = e.ctrlKey || e.metaKey;
    if ($('#dlg').open) return;
    if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); saveNow(true); return; }
    if (S.view !== 'glyphs' || !S.project) return;
    if (mod && e.key.toLowerCase() === 'f') { e.preventDefault(); $('#gSearch').focus(); $('#gSearch').select(); return; }
    if (inField(e.target)) return;
    if (mod && e.key.toLowerCase() === 'a') { e.preventDefault(); selectAllVisible(); return; }
    if (e.key === 'Enter' && S.sel.size === 1) { openEditor(Array.from(S.sel)[0]); return; }
    if (e.key === 'Escape') { S.sel = new Set(); S.anchor = null; afterSelect(); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (S.sel.size) { e.preventDefault(); removeCps(Array.from(S.sel)); } return;
    }
    var d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -grid.cols(), ArrowDown: grid.cols() }[e.key];
    if (d && S.items.length) {
      e.preventDefault();
      var cur = S.anchor === null ? -1 : S.items.indexOf(S.anchor);
      var i = cur < 0 ? 0 : Math.max(0, Math.min(S.items.length - 1, cur + d));
      var cp = S.items[i];
      selectCp(cp, e.shiftKey ? { shift: true, toggle: false } : {});
      grid.scrollToIndex(i);
    }
  }

  /* ================= 起動 ================= */
  function bindGlobal() {
    document.querySelectorAll('#tabs button').forEach(function (b) {
      b.addEventListener('click', function () { if (!b.disabled) switchView(b.dataset.view); });
    });
    $('#btnSave').addEventListener('click', function () { saveNow(true); });
    $('#btnTheme').addEventListener('click', function () {
      var t = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      lsSet('fs-theme', t); applyTheme(t);
    });
    $('#hNew').addEventListener('click', createProject);
    $('#hImport').addEventListener('click', function () { $('#fileJson').click(); });
    $('#fileJson').addEventListener('change', function (e) {
      var file = e.target.files[0]; e.target.value = '';
      if (!file) return;
      var r = new FileReader();
      r.onerror = function () { toast('ファイルを読み込めませんでした', true); };
      r.onload = function () {
        var list;
        try { list = FS.store.parseImport(String(r.result)); } catch (err) { toast(err.message, true); return; }
        Promise.all(list.map(function (p) { return FS.store.put(p); })).then(function () {
          toast(list.length + '件のプロジェクトを読み込みました'); renderHome();
        }).catch(function (err) { toast('保存できませんでした: ' + (err && err.message), true); });
      };
      r.readAsText(file);
    });
    $('#hBackup').addEventListener('click', function () {
      FS.store.allProjects().then(function (all) {
        if (!all.length) { toast('バックアップするプロジェクトがありません', true); return; }
        download('fontstudio-backup-' + new Date().toISOString().slice(0, 10) + '.json', FS.store.backupJSON(all));
        toast(all.length + '件をバックアップしました');
      }).catch(function (err) { toast('バックアップできませんでした: ' + (err && err.message), true); });
    });
    $('#projList').addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]'); if (!b) return;
      var card = b.closest('.pcard'), id = card.dataset.id, name = card.querySelector('h2').textContent;
      if (b.dataset.act === 'open') openProject(id);
      else if (b.dataset.act === 'dup') FS.store.duplicate(id).then(function (c) { toast('「' + c.name + '」を作成しました'); renderHome(); })
        .catch(function (err) { toast('複製できませんでした: ' + (err && err.message), true); });
      else if (b.dataset.act === 'json') exportProject(id);
      else if (b.dataset.act === 'del') deleteProject(id, name);
    });
    $('#settingsBody').addEventListener('change', onSettingsChange);
    $('#settingsBody').addEventListener('click', onSettingsClick);
    document.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', function () { if (document.hidden && S.dirty) saveNow(); });
    window.addEventListener('pagehide', function () { if (S.dirty) saveNow(); });
    window.addEventListener('beforeunload', function (e) {
      if (S.dirty && S.project && (!S.project.settings.autosave || !S.dbOk)) { e.preventDefault(); e.returnValue = ''; }
    });
  }

  function init() {
    initTheme();
    bindGlyphView();
    bindGlobal();
    updateTabs(); renderStatus();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () { });
    var last = lsGet('fs-last'), view = lsGet('fs-view');
    FS.store.available().then(function () {
      if (!last) return null;
      return FS.store.get(last).catch(function () { return null; });
    }).catch(function (e) {
      S.dbOk = false;
      showBanner('ブラウザ内の保存領域を開けません。作業内容は保存されません。JSONで保存してください。（' + (e && e.message) + '）');
      return null;
    }).then(function (P) {
      if (P) { setProject(P); switchView(view === 'settings' ? 'settings' : 'glyphs'); }
      else switchView('home');
    });
  }
  FS.app = {
    project: function () { return S.project; },
    view: function () { return S.view; },
    markDirty: markDirty, toast: toast, dialog: dialog, ask: ask,
    selected: function () { return Array.from(S.sel); },
    adopt: function (P) {
      return FS.store.put(P).catch(function (e) { S.dbOk = false; showBanner('ブラウザ内に保存できません。JSONで保存してください。（' + (e && e.message) + '）'); }).then(function () { setProject(P); S.cat = 'upper'; switchView('glyphs'); });
    },
    switchView: switchView,
    registered: function () { return sortedReg(); },
    register: function (cp) { addCps(Array.isArray(cp) ? cp : [cp]); },
    glyphChanged: function (cp) { S.thumbs.delete(cp); if (grid) grid.invalidate(); },
    openEditor: function (cp) { openEditor(cp); },
    reload: function () {
      S.regCache = null; S.thumbs.clear(); FS.PixelEditor.reset(); FS.VectorEditor.reset();
      if (S.view === 'glyphs') refreshGlyphs(true); renderStatus();
    },
    kind: function (k) { lsSet('fs-edkind', k); },
    select: function (cp) { S.sel = new Set([cp]); S.anchor = cp; },
    pickDefault: function () {
      var P = S.project; if (!P) return null;
      var c = Array.from(S.sel).filter(function (cp) { return P.glyphs[cp]; });
      if (c.length) return c[0];
      var r = sortedReg(); return r.length ? r[0] : null;
    }
  };
  FS.PixelEditor.init(FS.app); FS.VectorEditor.init(FS.app); FS.ImageImport.init(FS.app); FS.ZipImport.init(FS.app); FS.Preview.init(FS.app); FS.Export.init(FS.app); FS.FontImport.init(FS.app); FS.ColorEmoji.init(FS.app); FS.ImageExport.init(FS.app); FS.Custom.init(FS.app);
  init();
})();

/* 作ったフォントを EditorS の他のエディターへ渡す */
;(function () {
  var btn = document.getElementById('btnUse'); if (!btn) return;
  btn.addEventListener('click', async function () {
    var A = window.FS.app, P = A && A.project();
    if (!P) return A.toast('先にプロジェクトを開いてください', true);
    var io = null; try { io = window.parent !== window && window.parent.CEIO; } catch (e) {}
    if (!io || !io.addFont) return A.toast('EditorSの中の「Font」から使ってください', true);
    btn.disabled = true;
    try {
      var r = window.FS.builder.buildSfnt(P, { format: 'ttf', style: 'Regular', weight: 400, fsType: 0, kerning: true, liga: true, subs: true, legacyKern: false, tol: 0.5, color: true });
      var url = await new Promise(function (ok, ng) { var fr = new FileReader(); fr.onload = function () { ok(fr.result); }; fr.onerror = ng; fr.readAsDataURL(new Blob([r.bytes], { type: 'font/ttf' })); });
      var n = await io.addFont(P.name || 'MyFont', url);
      A.toast('「' + n + '」を追加しました。コスチュームとアニメーションのフォント一覧で選べます');
    } catch (e) { A.toast('フォントを渡せませんでした: ' + (e && e.message), true); }
    finally { btn.disabled = false; }
  });
})();
