import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { API } from '@/App';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Printer, Download } from 'lucide-react';

const PaymentPlanView = () => {
  const [searchParams] = useSearchParams();
  const lawsuitId = searchParams.get('id');
  const [paymentPlan, setPaymentPlan] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (lawsuitId) {
      fetchPaymentPlan();
    }
  }, [lawsuitId]);

  const fetchPaymentPlan = async () => {
    try {
      const response = await axios.get(`${API}/api/lawsuits/${lawsuitId}/payment-plan`);
      setPaymentPlan(response.data);
    } catch (error) {
      console.error('Error fetching payment plan:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('tr-TR', {
      style: 'currency',
      currency: 'TRY',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(amount);
  };

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="spinner"></div>
      </div>
    );
  }

  if (!paymentPlan) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-xl text-gray-600">Ödeme planı bulunamadı</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-200 p-8">
      <div className="max-w-5xl mx-auto">
        {/* Print and PDF Buttons */}
        <div className="mb-4 no-print flex gap-3">
          <Button onClick={handlePrint} className="bg-red-700 hover:bg-red-800">
            <Printer className="w-4 h-4 mr-2" />
            Yazdır
          </Button>
          <Button 
            onClick={() => window.open(`${API}/lawsuits/${lawsuitId}/payment-plan/pdf`, '_blank')}
            className="bg-orange-600 hover:bg-orange-700"
          >
            <Download className="w-4 h-4 mr-2" />
            PDF İndir
          </Button>
        </div>

        {/* Document */}
        <Card className="shadow-2xl border-4 border-red-700">
          <CardContent className="p-0 bg-white" id="payment-plan-document">
            {/* Ziraat Bankası Header with Logo */}
            <div className="bg-gradient-to-r from-red-700 via-red-600 to-red-700 text-white p-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-4">
                  {/* Ziraat Logo */}
                  <div className="w-20 h-20 bg-white rounded-full flex items-center justify-center shadow-lg">
                    <img 
                      src="https://upload.wikimedia.org/wikipedia/commons/thumb/0/0b/Ziraat_Bankas%C4%B1_logo.svg/1200px-Ziraat_Bankas%C4%B1_logo.svg.png" 
                      alt="Ziraat Bankası"
                      className="w-16 h-16 object-contain"
                      onError={(e) => {
                        e.target.style.display = 'none';
                        e.target.parentElement.innerHTML = '<div class="text-red-700 font-bold text-2xl">Z</div>';
                      }}
                    />
                  </div>
                  <div>
                    <h1 className="text-2xl font-bold">T.C. ZİRAAT BANKASI A.Ş.</h1>
                    <p className="text-red-100 text-sm">Türkiye'nin Bankası</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-sm text-red-100">Belge No</p>
                  <p className="font-bold text-base">{paymentPlan.document_number}</p>
                  <p className="text-xs text-red-100 mt-1">{paymentPlan.document_date}</p>
                </div>
              </div>
            </div>

            {/* Court Decision Banner */}
            <div className="bg-amber-50 border-y-4 border-amber-700 p-5">
              <div className="flex items-center justify-center mb-2">
                <svg className="w-10 h-10 text-amber-800" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M10 2a1 1 0 011 1v1.323l3.954 1.582 1.599-.8a1 1 0 01.894 1.79l-1.233.616 1.738 5.42a1 1 0 01-.285 1.05A3.989 3.989 0 0115 15a3.989 3.989 0 01-2.667-1.019 1 1 0 01-.285-1.05l1.715-5.349L11 6.477V16h2a1 1 0 110 2H7a1 1 0 110-2h2V6.477L6.237 7.582l1.715 5.349a1 1 0 01-.285 1.05A3.989 3.989 0 015 15a3.989 3.989 0 01-2.667-1.019 1 1 0 01-.285-1.05l1.738-5.42-1.233-.617a1 1 0 01.894-1.788l1.599.799L9 4.323V3a1 1 0 011-1z" />
                </svg>
              </div>
              <h2 className="text-2xl font-bold text-amber-900 mb-1 text-center">{paymentPlan.document_title}</h2>
              <p className="text-amber-800 font-bold text-center">{paymentPlan.document_subtitle}</p>
              <p className="text-amber-700 mt-2 text-center font-semibold">{paymentPlan.court.name}</p>
              <p className="text-amber-700 text-center text-sm">Karar Tarihi: {paymentPlan.court.decision_date} | Karar No: {paymentPlan.court.decision_number}</p>
            </div>

            <div className="p-10">
              {/* Company Info */}
              <div className="mb-6 bg-red-50 p-5 rounded border-l-4 border-red-700">
                <h2 className="text-lg font-bold text-red-900 mb-3 uppercase">Alacaklı Şirket Bilgileri</h2>
                <div className="space-y-1 text-gray-800 text-sm">
                  <p className="font-bold text-base">{paymentPlan.company.name}</p>
                  <p>{paymentPlan.company.address}</p>
                  <p>Vergi Dairesi: {paymentPlan.company.tax_office}</p>
                  <p>Vergi No: {paymentPlan.company.tax_number}</p>
                  <p className="font-semibold text-red-800 mt-2">Yetkili: {paymentPlan.company.representative}</p>
                </div>
              </div>

              {/* Agreement Summary */}
              <div className="mb-6 bg-gradient-to-br from-green-50 to-green-100 p-5 rounded border-2 border-green-700 shadow-lg">
                <h2 className="text-xl font-bold text-green-900 mb-3 text-center uppercase">Alacak ve Taksit Özeti</h2>
                <div className="bg-white p-3 rounded mb-3">
                  <div className="grid grid-cols-2 gap-3 text-center text-sm">
                    <div className="border-r border-gray-300 pr-2">
                      <p className="text-gray-600 text-xs mb-1">Blokeli Hesap Bakiyesi</p>
                      <p className="text-xl font-bold text-blue-700">{formatCurrency(paymentPlan.agreement.blocked_account_amount)}</p>
                    </div>
                    <div className="pl-2">
                      <p className="text-gray-600 text-xs mb-1">Tahakkuk Eden Faiz</p>
                      <p className="text-xl font-bold text-orange-700">{formatCurrency(paymentPlan.agreement.accrued_interest)}</p>
                    </div>
                  </div>
                </div>
                <div className="bg-green-700 text-white p-3 rounded text-center mb-3">
                  <p className="text-xs mb-1">TOPLAM ALACAK TUTARI</p>
                  <p className="text-3xl font-bold">{formatCurrency(paymentPlan.agreement.total_amount)}</p>
                </div>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="bg-white p-2 rounded text-center">
                    <p className="text-gray-600 text-xs">Taksit Sayısı</p>
                    <p className="text-xl font-bold text-green-700">{paymentPlan.agreement.installment_count}</p>
                  </div>
                  <div className="bg-white p-2 rounded text-center">
                    <p className="text-gray-600 text-xs">Her Taksit</p>
                    <p className="text-xl font-bold text-green-700">{formatCurrency(paymentPlan.agreement.installment_amount)}</p>
                  </div>
                </div>
              </div>

              {/* Installment Schedule */}
              <div className="mb-6">
                <h2 className="text-xl font-bold text-white bg-red-700 p-2 rounded-t uppercase">Taksit Planı - AYLIK Ödeme</h2>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr className="bg-red-700 text-white">
                        <th className="border border-red-800 px-3 py-3 text-left">Taksit</th>
                        <th className="border border-red-800 px-3 py-3 text-right">Tutar</th>
                        <th className="border border-red-800 px-3 py-3 text-center">Vade</th>
                        <th className="border border-red-800 px-3 py-3 text-left">IBAN</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paymentPlan.agreement.installments.map((installment, index) => (
                        <tr key={index} className={index % 2 === 0 ? 'bg-red-50' : 'bg-white'}>
                          <td className="border border-gray-300 px-3 py-3 font-bold text-red-700">
                            {installment.number}. TAKSİT
                          </td>
                          <td className="border border-gray-300 px-3 py-3 text-right font-bold text-green-700">
                            {formatCurrency(installment.amount)}
                          </td>
                          <td className="border border-gray-300 px-3 py-3 text-center font-bold">
                            {installment.due_date}
                          </td>
                          <td className="border border-gray-300 px-3 py-3 font-mono text-xs text-blue-700">
                            {paymentPlan.agreement.iban}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-green-700 text-white font-bold">
                        <td className="border border-green-800 px-3 py-3 text-base">TOPLAM</td>
                        <td className="border border-green-800 px-3 py-3 text-right text-xl">
                          {formatCurrency(paymentPlan.agreement.total_amount)}
                        </td>
                        <td className="border border-green-800 px-3 py-3" colSpan="2"></td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Legal Basis */}
              <div className="mb-6 bg-gray-50 border-l-4 border-gray-700 p-5 rounded">
                <h2 className="text-lg font-bold text-gray-900 mb-3 flex items-center uppercase">
                  <svg className="w-5 h-5 mr-2" fill="currentColor" viewBox="0 0 20 20">
                    <path d="M10 2a1 1 0 011 1v1.323l3.954 1.582 1.599-.8a1 1 0 01.894 1.79l-1.233.616 1.738 5.42a1 1 0 01-.285 1.05A3.989 3.989 0 0115 15a3.989 3.989 0 01-2.667-1.019 1 1 0 01-.285-1.05l1.715-5.349L11 6.477V16h2a1 1 0 110 2H7a1 1 0 110-2h2V6.477L6.237 7.582l1.715 5.349a1 1 0 01-.285 1.05A3.989 3.989 0 015 15a3.989 3.989 0 01-2.667-1.019 1 1 0 01-.285-1.05l1.738-5.42-1.233-.617a1 1 0 01.894-1.788l1.599.799L9 4.323V3a1 1 0 011-1z" />
                  </svg>
                  Hukuki Dayanak ve Şartlar
                </h2>
                <ol className="list-decimal list-inside space-y-2 text-gray-700 text-xs leading-relaxed">
                  {paymentPlan.legal_basis.map((term, index) => (
                    <li key={index} className="pl-1">
                      <span className="font-medium">{term}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Execution Clause */}
              <div className="mb-6 bg-amber-100 border-4 border-amber-700 p-4 rounded">
                <div className="flex items-start space-x-2">
                  <svg className="w-6 h-6 text-amber-800 flex-shrink-0 mt-1" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                  <div>
                    <h3 className="text-base font-bold text-amber-900 mb-1 uppercase">Mahkeme Kararı - İcra Emri</h3>
                    <p className="text-gray-800 text-xs leading-relaxed font-semibold">
                      {paymentPlan.execution_clause}
                    </p>
                  </div>
                </div>
              </div>

              {/* Signatures */}
              <div className="mt-8 pt-6 border-t-4 border-gray-700">
                {/* Court Approval */}
                <div className="bg-gradient-to-b from-gray-50 to-gray-100 p-5 rounded-lg border-4 border-gray-800 mb-5 shadow-lg">
                  <h3 className="text-base font-bold text-gray-900 mb-4 text-center uppercase tracking-wider">Mahkeme Onayı</h3>
                  <div className="text-center">
                    <p className="font-bold text-red-900 text-sm mb-2">{paymentPlan.signatures.court}</p>
                    {/* Official Court Stamp - Worn effect */}
                    <div className="my-4 mx-auto w-52 h-52 relative">
                      {/* Outer circle with worn effect */}
                      <div className="absolute inset-0 rounded-full" style={{
                        border: '6px solid #7f1d1d',
                        opacity: 0.85,
                        filter: 'blur(0.3px)'
                      }}></div>
                      {/* Inner stamp area */}
                      <div className="absolute inset-2 rounded-full bg-red-50 flex items-center justify-center" style={{
                        border: '3px solid #991b1b',
                        opacity: 0.9,
                        background: 'radial-gradient(circle, #fef2f2 0%, #fee2e2 100%)'
                      }}>
                        {/* T.C. Symbol */}
                        <div className="absolute top-6 left-1/2 transform -translate-x-1/2">
                          <div className="text-red-900 font-bold text-lg tracking-wider">T.C.</div>
                        </div>
                        {/* Main content */}
                        <div className="text-center px-2">
                          <p className="text-[9px] font-bold text-red-900 leading-tight tracking-tight uppercase">
                            TÜRKİYE CUMHURİYETİ<br/>
                            ANKARA 3. İDARİ TAM YARGI<br/>
                            MAHKEMESİ<br/>
                            <span className="text-[8px]">HAKİM: MURAT TUFAN</span>
                          </p>
                        </div>
                        {/* Bottom stars decoration */}
                        <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 flex space-x-1">
                          <span className="text-red-900 text-xs">★</span>
                          <span className="text-red-900 text-xs">★</span>
                          <span className="text-red-900 text-xs">★</span>
                        </div>
                      </div>
                      {/* Signature overlay with worn ink effect */}
                      <div className="absolute bottom-12 left-1/2 transform -translate-x-1/2">
                        <div className="font-serif italic text-2xl text-red-950 font-bold" style={{
                          transform: 'rotate(-12deg)',
                          opacity: 0.85,
                          textShadow: '0.5px 0.5px 1px rgba(0,0,0,0.3)'
                        }}>
                          {paymentPlan.signatures.judge_signature}
                        </div>
                      </div>
                      {/* Worn texture overlay */}
                      <div className="absolute inset-0 rounded-full pointer-events-none" style={{
                        background: 'radial-gradient(circle at 30% 40%, rgba(0,0,0,0.05) 0%, transparent 40%), radial-gradient(circle at 70% 60%, rgba(0,0,0,0.03) 0%, transparent 30%)'
                      }}></div>
                    </div>
                    <p className="font-bold text-sm mt-2">{paymentPlan.signatures.judge}</p>
                    <p className="text-xs text-gray-600">{paymentPlan.signatures.clerk}</p>
                    <p className="text-xs text-gray-500 mt-1">Tarih: {paymentPlan.court.decision_date}</p>
                  </div>
                </div>
                
                <div className="grid grid-cols-2 gap-5 text-sm">
                  {/* Bank Representative */}
                  <div className="bg-gradient-to-b from-red-50 to-white p-4 rounded-lg border-3 border-red-800 shadow-md">
                    <h4 className="font-bold text-red-900 mb-3 text-center uppercase text-xs tracking-wider">Banka Temsilcisi</h4>
                    {/* Ziraat Bank Official Stamp */}
                    <div className="mx-auto w-36 h-36 relative mb-2">
                      {/* Outer circle */}
                      <div className="absolute inset-0 rounded-full" style={{
                        border: '5px solid #991b1b',
                        opacity: 0.9
                      }}></div>
                      {/* Inner area */}
                      <div className="absolute inset-1 rounded-full bg-white flex items-center justify-center" style={{
                        border: '2px solid #b91c1c',
                        opacity: 0.95
                      }}>
                        {/* Wheat/Başak icon representation */}
                        <div className="text-center">
                          <div className="text-red-900 font-bold text-lg mb-1">🌾</div>
                          <p className="text-[8px] font-bold text-red-900 leading-tight tracking-tight uppercase">
                            T.C. ZİRAAT BANKASI<br/>
                            A.Ş.<br/>
                            GENEL MÜDÜRLÜK<br/>
                            <span className="text-[7px]">ANKARA</span>
                          </p>
                        </div>
                      </div>
                      {/* Signature */}
                      <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2">
                        <div className="font-serif italic text-base text-red-950 font-bold" style={{
                          transform: 'rotate(-8deg)',
                          opacity: 0.85
                        }}>
                          A.Yılmaz
                        </div>
                      </div>
                      {/* Worn effect */}
                      <div className="absolute inset-0 rounded-full pointer-events-none" style={{
                        background: 'radial-gradient(circle at 40% 30%, rgba(0,0,0,0.04) 0%, transparent 35%)'
                      }}></div>
                    </div>
                    <p className="font-bold text-gray-900 text-xs text-center mt-2">{paymentPlan.signatures.bank_representative}</p>
                    <p className="text-[10px] text-gray-600 text-center">{paymentPlan.signatures.bank_signature}</p>
                  </div>

                  {/* Company Representative */}
                  <div className="bg-gradient-to-b from-orange-50 to-white p-4 rounded-lg border-3 border-orange-800 shadow-md">
                    <h4 className="font-bold text-orange-900 mb-3 text-center uppercase text-xs tracking-wider">Şirket Temsilcisi</h4>
                    {/* Company Stamp */}
                    <div className="mx-auto w-36 h-36 relative mb-2">
                      {/* Outer circle */}
                      <div className="absolute inset-0 rounded-full" style={{
                        border: '5px solid #c2410c',
                        opacity: 0.9
                      }}></div>
                      {/* Inner area */}
                      <div className="absolute inset-1 rounded-full bg-white flex items-center justify-center" style={{
                        border: '2px solid #ea580c',
                        opacity: 0.95
                      }}>
                        <div className="text-center px-1">
                          <p className="text-[8px] font-bold text-orange-900 leading-tight tracking-tight uppercase">
                            E.P.A LOJİSTİK VE<br/>
                            İLAÇ TAŞIMA<br/>
                            <span className="text-[7px]">VERGİ NO: 1234567890<br/>
                            İZMİR</span>
                          </p>
                        </div>
                      </div>
                      {/* Signature */}
                      <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2">
                        <div className="font-serif italic text-lg text-orange-950 font-bold" style={{
                          transform: 'rotate(-10deg)',
                          opacity: 0.85
                        }}>
                          {paymentPlan.signatures.company_signature}
                        </div>
                      </div>
                      {/* Worn effect */}
                      <div className="absolute inset-0 rounded-full pointer-events-none" style={{
                        background: 'radial-gradient(circle at 35% 45%, rgba(0,0,0,0.04) 0%, transparent 35%)'
                      }}></div>
                    </div>
                    <p className="font-bold text-gray-900 text-xs text-center mt-2">{paymentPlan.signatures.company_representative}</p>
                  </div>
                </div>
              </div>

              {/* QR Code and Footer - Official Style */}
              <div className="mt-6 pt-5 border-t-4 border-gray-600">
                <div className="flex items-center justify-between">
                  {/* Official QR Code with UYAP Style */}
                  <div className="text-center bg-gray-50 p-3 rounded border-2 border-gray-700">
                    <div className="w-36 h-36 bg-white border-3 border-black flex items-center justify-center mb-2 p-1 shadow-lg">
                      {/* More realistic QR Code pattern */}
                      <svg viewBox="0 0 140 140" className="w-full h-full">
                        {/* Position markers (corners) */}
                        <rect x="8" y="8" width="35" height="35" fill="black"/>
                        <rect x="13" y="13" width="25" height="25" fill="white"/>
                        <rect x="18" y="18" width="15" height="15" fill="black"/>
                        
                        <rect x="97" y="8" width="35" height="35" fill="black"/>
                        <rect x="102" y="13" width="25" height="25" fill="white"/>
                        <rect x="107" y="18" width="15" height="15" fill="black"/>
                        
                        <rect x="8" y="97" width="35" height="35" fill="black"/>
                        <rect x="13" y="102" width="25" height="25" fill="white"/>
                        <rect x="18" y="107" width="15" height="15" fill="black"/>
                        
                        {/* Alignment pattern */}
                        <rect x="105" y="105" width="15" height="15" fill="black"/>
                        <rect x="108" y="108" width="9" height="9" fill="white"/>
                        <rect x="111" y="111" width="3" height="3" fill="black"/>
                        
                        {/* Timing patterns */}
                        <rect x="48" y="8" width="5" height="5" fill="black"/>
                        <rect x="58" y="8" width="5" height="5" fill="black"/>
                        <rect x="68" y="8" width="5" height="5" fill="black"/>
                        <rect x="78" y="8" width="5" height="5" fill="black"/>
                        <rect x="88" y="8" width="5" height="5" fill="black"/>
                        
                        <rect x="8" y="48" width="5" height="5" fill="black"/>
                        <rect x="8" y="58" width="5" height="5" fill="black"/>
                        <rect x="8" y="68" width="5" height="5" fill="black"/>
                        <rect x="8" y="78" width="5" height="5" fill="black"/>
                        <rect x="8" y="88" width="5" height="5" fill="black"/>
                        
                        {/* Data modules - More complex pattern */}
                        <rect x="48" y="23" width="10" height="5" fill="black"/>
                        <rect x="63" y="23" width="5" height="10" fill="black"/>
                        <rect x="73" y="28" width="15" height="5" fill="black"/>
                        <rect x="48" y="33" width="5" height="10" fill="black"/>
                        <rect x="58" y="38" width="10" height="5" fill="black"/>
                        <rect x="73" y="38" width="5" height="5" fill="black"/>
                        <rect x="83" y="33" width="10" height="10" fill="black"/>
                        
                        <rect x="23" y="48" width="10" height="5" fill="black"/>
                        <rect x="38" y="48" width="5" height="10" fill="black"/>
                        <rect x="48" y="53" width="15" height="10" fill="black"/>
                        <rect x="68" y="48" width="5" height="15" fill="black"/>
                        <rect x="78" y="53" width="10" height="5" fill="black"/>
                        <rect x="93" y="48" width="5" height="10" fill="black"/>
                        
                        <rect x="23" y="68" width="5" height="10" fill="black"/>
                        <rect x="33" y="73" width="10" height="5" fill="black"/>
                        <rect x="48" y="68" width="5" height="5" fill="black"/>
                        <rect x="58" y="68" width="10" height="10" fill="black"/>
                        <rect x="73" y="73" width="5" height="5" fill="black"/>
                        <rect x="83" y="68" width="10" height="5" fill="black"/>
                        <rect x="98" y="73" width="5" height="10" fill="black"/>
                        
                        <rect x="23" y="83" width="10" height="5" fill="black"/>
                        <rect x="38" y="88" width="5" height="5" fill="black"/>
                        <rect x="48" y="83" width="15" height="10" fill="black"/>
                        <rect x="68" y="88" width="10" height="5" fill="black"/>
                        <rect x="83" y="83" width="5" height="5" fill="black"/>
                        <rect x="93" y="88" width="10" height="10" fill="black"/>
                        
                        <rect x="48" y="98" width="10" height="5" fill="black"/>
                        <rect x="63" y="103" width="5" height="10" fill="black"/>
                        <rect x="73" y="98" width="5" height="15" fill="black"/>
                        <rect x="83" y="103" width="10" height="5" fill="black"/>
                        <rect x="98" y="98" width="5" height="10" fill="black"/>
                        
                        <rect x="48" y="113" width="5" height="10" fill="black"/>
                        <rect x="58" y="118" width="10" height="5" fill="black"/>
                        <rect x="73" y="118" width="5" height="10" fill="black"/>
                        <rect x="83" y="113" width="10" height="10" fill="black"/>
                      </svg>
                    </div>
                    {/* UYAP Style Barcode Number */}
                    <div className="text-[9px] font-mono text-gray-900 font-semibold tracking-wider mb-1">
                      2025147-8365142-9874523
                    </div>
                    <p className="text-[9px] text-gray-700 font-semibold leading-tight border-t border-gray-400 pt-1">
                      Bu belgenin doğruluğu<br/>
                      <span className="text-red-800 font-bold">UYAP</span> sistemi üzerinden<br/>
                      QR kod ile sorgulanabilir
                    </p>
                    <p className="text-[8px] text-gray-600 mt-1">
                      Belge No: İTYM 2025/1247 K.<br/>
                      <span className="underline">uyap.gov.tr/verify</span>
                    </p>
                  </div>
                  
                  {/* Footer Info - Official Language */}
                  <div className="flex-1 text-right px-6">
                    <div className="bg-amber-50 border-l-4 border-amber-700 p-3 rounded">
                      <p className="text-xs text-gray-800 leading-relaxed font-semibold">
                        İşbu belge, Ankara 3. İdari Tam Yargı Mahkemesi'nin<br/>
                        <span className="text-red-800 font-bold text-sm">24.11.2025 tarih ve 2025/1247 sayılı</span><br/>
                        kararı ile <span className="font-bold text-red-900 text-base">EMREDİLMİŞTİR</span>.
                      </p>
                      <div className="mt-2 pt-2 border-t border-amber-300">
                        <p className="text-[9px] text-gray-700 leading-relaxed">
                          Bu belge 6100 sayılı Hukuk Muhakemeleri Kanunu ve<br/>
                          2577 sayılı İdari Yargılama Usulü Kanunu gereğince<br/>
                          <span className="font-bold">kesin ve bağlayıcıdır</span>. Temyiz yolu kapalıdır.
                        </p>
                      </div>
                    </div>
                    <p className="text-[9px] text-gray-500 mt-2">
                      Belge Oluşturma Tarihi: {new Date().toLocaleDateString('tr-TR', { 
                        day: '2-digit', 
                        month: 'long', 
                        year: 'numeric' 
                      })}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Red Bar */}
            <div className="bg-red-700 text-white text-center py-2 text-xs font-semibold">
              T.C. ZİRAAT BANKASI A.Ş. - ANKARA 3. İDARİ TAM YARGI MAHKEMESİ KARARI
            </div>
          </CardContent>
        </Card>
      </div>

      <style>{`
        @media print {
          .no-print {
            display: none !important;
          }
          body {
            background: white !important;
          }
          #payment-plan-document {
            box-shadow: none !important;
          }
        }
      `}</style>
    </div>
  );
};

export default PaymentPlanView;
